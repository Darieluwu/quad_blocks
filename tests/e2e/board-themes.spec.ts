import { expect, test, type Page, type WebSocketRoute } from '@playwright/test'
import type { CharacterId } from '../../src/characters/catalog'
import { HEIGHT } from '../../src/engine/rules'
import { makeMatch, makeTeamsMatch, snapshot, type Frame, type MatchStart } from '../../src/online/protocol'
import { openLobby } from './navigation'

const palettes:Record<CharacterId,string[]> = {
  volt:['#FF5266','#FFDD56'],nix:['#75CFFF','#EAFAFF'],pix:['#39EBD3','#BAFF67'],astra:['#BF92FF','#F8E1B0'],
  blaze:['#FF742D','#FFD789'],pengu:['#BD8BFF','#FFD670'],kira:['#FF65B9','#62EFFF'],
}
const colors = ['#31D8F5','#5475F5','#FF993E','#FFD84C','#39E6A0','#B875F5','#F45370']
const card = (page:Page,slot:number) => page.locator(`#arena [data-player="${slot}"]`)

async function mockRoom(page:Page, characters:CharacterId[], format:'teams'|'blitz', attackAnimations=true) {
  const start:MatchStart = {seed:'board-themes',names:['A','B','C','D'],levels:[null,5,null,5],characters,countdown:0,format}
  const blitz = makeMatch(start.seed,start.levels)
  const match = format==='blitz' ? blitz : makeTeamsMatch(start)
  let connection!:WebSocketRoute
  let id = 0
  await page.addInitScript(attackAnimations=>localStorage.setItem('quad-blocks-v1',JSON.stringify({
    characterOptions:{attackAnimations,attackVoices:false},battleIntro:'off',
  })),attackAnimations)
  await page.routeWebSocket('**/api/salas/*',socket=>{
    connection = socket
    socket.onMessage(message=>{
      if (JSON.parse(String(message)).type!=='join') return
      connection.send(JSON.stringify({type:'welcome',slot:0,inputSeq:0}))
      connection.send(JSON.stringify({type:'start',...start}))
    })
  })
  await page.goto('/')
  await page.locator('[data-main-action="online"]').click()
  await page.getByRole('button',{name:'Crear sala'}).click()
  await expect(page.locator('#arena .player')).toHaveCount(4)
  const publish = (events:Frame['events']=[])=>{
    match.now++
    const frame:Frame = {type:'frame',frameId:++id,state:snapshot(match),acks:[0,0,0,0],events,fallen:[]}
    connection.send(JSON.stringify(frame))
  }
  return {match,blitz,publish}
}

const sample = (page:Page,slot:number,selector:string,rect:number[], color:string) =>
  card(page,slot).locator(selector).evaluate((canvas,{rect,color})=>{
    const buffer = (canvas as HTMLCanvasElement).getContext('2d')!.getImageData(rect[0],rect[1],rect[2],rect[3]).data
    const rgb = color.slice(1).match(/.{2}/g)!.map(x=>parseInt(x,16))
    for (let offset=0;offset<buffer.length;offset+=4) {
      if (rgb.every((value,i)=>buffer[offset+i]===value) && buffer[offset+3]===255) return true
    }
    return false
  },{rect,color})

for (const characters of [['volt','nix','pix','astra'],['blaze','pengu','kira','volt']] as CharacterId[][]) {
  test(`materiales, piezas, Ghost y SURGE de ${characters.join(', ')}`,async ({page},info)=>{
    const errors: string[] = []
    page.on('pageerror',error=>errors.push(error.message))
    const {match,publish} = await mockRoom(page,characters,'teams')
    for (const player of match.players) {
      player.board[HEIGHT-1].splice(0,7,'I','J','L','O','S','T','Z')
      player.active = {kind:'T',rotation:0,x:3,y:3}
      player.next = ['I','J','L','O','S']
      player.hold = 'I'
      player.zone.energy = 60
      player.danger = 1
    }
    publish()
    await expect(card(page,0).locator('.zone-label strong')).toHaveText('60%')
    for (const [slot,id] of characters.entries()) {
      const view = card(page,slot)
      await expect(view).toHaveAttribute('data-board-theme',id)
      expect(await view.evaluate(node=>{
        const style = getComputedStyle(node)
        return ['--character-color','--theme-accent'].map(key=>style.getPropertyValue(key).trim().toUpperCase())
      })).toEqual(palettes[id])
      await expect(view.locator('.danger-label')).toHaveText('PELIGRO')
      for (const [column,color] of colors.entries()) {
        expect(await sample(page,slot,'.board',[column*26,(HEIGHT-1)*26,26,26],color)).toBe(true)
      }
      expect(await sample(page,slot,'.board',[4*26,3*26,26,26],colors[5])).toBe(true)
      expect(await sample(page,slot,'.hold',[0,0,58,38],colors[0])).toBe(true)
      expect(await sample(page,slot,'.next',[0,0,96,62],colors[0])).toBe(true)
      const board = view.locator('canvas.board')
      const landingPixels = () => board.evaluate(node=>{
        const canvas = node as HTMLCanvasElement
        return Array.from(canvas.getContext('2d')!.getImageData(78,520,104,78).data).join(',')
      })
      const withGhost = await landingPixels()
      const player = match.players[slot]
      player.dead = true
      publish()
      await expect(view).toHaveClass(/\bdead\b/)
      const withoutGhost = await landingPixels()
      expect(withGhost).not.toBe(withoutGhost)
      player.dead = false
    }
    publish()
    const imageFor = (selector:string) => page.locator(`#arena .player ${selector}`).evaluateAll(nodes=>
      nodes.map(node=>(node as HTMLCanvasElement).toDataURL()))
    for (const selector of ['.hold','.next','.board']) expect(new Set(await imageFor(selector)).size).toBe(4)
    for (const player of match.players) {
      player.zone.activate(player.rules)
      player.zone.duration = 100
      player.zone.remaining = 75
    }
    publish()
    for (let slot=0;slot<4;slot++) {
      await expect(card(page,slot)).toHaveClass(/\bzoned\b/)
      const fill = card(page,slot).locator('.meter > div')
      await expect(fill).toHaveAttribute('style',/width: 75%/)
      for (const color of palettes[characters[slot]]) {
        const rgb = color.slice(1).match(/../g)!.map(channel=>parseInt(channel,16)).join(', ')
        expect(await fill.evaluate(node=>getComputedStyle(node).backgroundImage)).toContain(`rgb(${rgb})`)
      }
    }
    await page.screenshot({path:info.outputPath('temas-surge.png'),animations:'disabled'})
    match.players[0].danger = 2
    publish([{slot:0,event:{type:'critical'}}])
    await expect(card(page,0).locator('.danger-label')).toHaveText('¡ALARMA!')
    await expect(card(page,0).locator('.well')).toHaveCSS('border-top-color','rgb(255, 99, 120)')
    await page.setViewportSize({width:700,height:850})
    await expect(card(page,0).locator('.board')).toBeVisible()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(700)
    expect(errors).toEqual([])
  })
}

test('bloqueo, limpieza, ataques simultáneos y rutas con efectos reducidos',async ({page})=>{
  const {match,publish} = await mockRoom(page,['volt','nix','kira','astra'],'teams')
  for (const player of match.players) {
    player.active = {kind:'I',rotation:0,x:3,y:HEIGHT-2}
    for (let x=0;x<10;x++) if (x<3 || x>6) player.board[HEIGHT-1][x] = 'J'
  }
  publish()
  await expect.poll(()=>sample(page,0,'.board',[0,(HEIGHT-1)*26,26,26],colors[1])).toBe(true)
  await page.evaluate(()=>{
    const animate = Element.prototype.animate
    Element.prototype.animate = function(...args:Parameters<Element['animate']>) {
      const animation = animate.apply(this,args)
      if (this.matches('.projectile,.theme-lock,.theme-clear')) animation.pause()
      return animation
    }
  })
  const attacks:Frame['events'] = [{slot:2,event:{type:'incoming',source:0,detail:'4'}},
    {slot:1,event:{type:'incoming',source:3,detail:'2'}},
    {slot:0,event:{type:'incoming',source:2,detail:'3'}},
    {slot:3,event:{type:'incoming',source:1,detail:'1'}}]
  publish([...attacks,{slot:0,event:{type:'lock'}},{slot:0,event:{type:'single'}}])
  await expect(page.locator('.projectile-electric[data-from="0"][data-to="2"]')).toBeVisible()
  await expect(page.locator('.projectile-cosmic[data-from="3"][data-to="1"]')).toBeVisible()
  await expect(page.locator('.projectile-kinetic[data-from="2"][data-to="0"]')).toBeVisible()
  await expect(page.locator('.projectile-frost[data-from="1"][data-to="3"]')).toBeVisible()
  expect(await card(page,0).locator('.theme-lock').evaluate(el=>el.getAnimations().length)).toBe(1)
  const row = card(page,0).locator('.theme-clear').first()
  expect(await row.evaluate(el=>el.getAnimations().length)).toBe(1)
  expect(await row.evaluate(el=>parseFloat((el as HTMLElement).style.top))).toBeCloseTo((HEIGHT-1)/HEIGHT*100,2)
  await page.locator('.projectile').evaluateAll(nodes=>nodes.forEach(node=>node.getAnimations().forEach(animation=>animation.finish())))
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.setViewportSize({width:700,height:850})
  await page.clock.install()
  await page.clock.pauseAt(await page.evaluate(()=>Date.now()+50))
  publish(attacks)
  const reduced = page.locator('.projectile-direction[data-from="0"][data-to="2"]')
  await expect(reduced).toBeVisible()
  expect(await reduced.evaluate(el=>Math.abs(parseFloat(getComputedStyle(el).getPropertyValue('--bearing'))))).toBeCloseTo(Math.PI/2,1)
  expect(await reduced.evaluate(el=>el.getAnimations().length)).toBe(0)
  await expect(card(page,0).locator('.theme-lock')).toBeHidden()
  await page.clock.runFor(550)
  await expect(reduced).toHaveCount(0)
})

test('VS4 local con teclado y tres IA mantiene cuatro temas',async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem('quad-blocks-v1',JSON.stringify({
    characters:['kira','nix','astra','blaze'],battleIntro:'off',
    controllers:[{}, {bot:true,level:5}, {bot:true,level:5}, {bot:true,level:5}],
  })))
  await page.goto('/')
  await page.clock.install()
  await openLobby(page,'versus')
  for (let slot=0;slot<4;slot++) await page.locator(`[data-ready="${slot}"]`).click()
  await page.getByRole('button',{name:'Iniciar partida'}).click()
  await page.clock.pauseAt(await page.evaluate(()=>Date.now()+50))
  await page.clock.runFor(3400)
  expect(await page.locator('#arena .player').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('data-board-theme'))))
    .toEqual(['kira','nix','astra','blaze'])
  const hold = card(page,0).locator('.hold')
  const image = () => hold.evaluate(node=>(node as HTMLCanvasElement).toDataURL())
  const before = await image()
  await page.keyboard.press('KeyF')
  await page.clock.runFor(60)
  expect(await image()).not.toBe(before)
  await page.keyboard.press('KeyW')
  await page.clock.runFor(660)
  await expect(card(page,1).locator('.bot-tag')).toBeVisible()
})

test('Blitz conserva temas en las reservas, el relevo y la resurrección',async ({page})=>{
  const {blitz,publish} = await mockRoom(page,['volt','pengu','blaze','kira'],'blitz',false)
  blitz.sides[0].active = 0
  blitz.sides[1].active = 2
  publish()
  await expect(card(page,0)).toHaveAttribute('data-state','active')
  await expect(card(page,1)).toHaveAttribute('data-state','reserve')
  await expect(card(page,1)).toHaveAttribute('data-board-theme','pengu')
  await expect(card(page,1).locator('.board')).toBeHidden()
  blitz.sides[0].active = 1
  blitz.turn++
  publish()
  await expect(card(page,1).locator('.board')).toBeVisible()
  await expect(card(page,1)).toHaveAttribute('data-board-theme','pengu')
  blitz.players[0].dead = true
  publish()
  await expect(card(page,0)).toHaveAttribute('data-state','down')
  blitz.players[0].dead = false
  blitz.sides[0].revivedAt = blitz.now
  publish([{slot:0,event:{type:'blitzRevived'}}])
  await expect(card(page,0)).toHaveAttribute('data-state','revived')
  await expect(card(page,0)).toHaveAttribute('data-board-theme','volt')
  await expect(page.locator('.character-showcase img:visible')).toHaveCount(0)
  await page.clock.install()
  await page.clock.pauseAt(await page.evaluate(()=>Date.now()+50))
  publish([{slot:2,event:{type:'incoming',source:1,detail:'4'}}])
  await expect(page.locator('.projectile-direction[data-from="1"][data-to="2"]')).toBeVisible()
})
