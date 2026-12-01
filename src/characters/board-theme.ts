import type { Cell } from '../engine/pieces'
import type { Kind } from '../engine/random'
import { CHARACTERS, type CharacterId } from './catalog'

export const PIECE_COLORS = {
  I:'#31D8F5', J:'#5475F5', L:'#FF993E', O:'#FFD84C', S:'#39E6A0', T:'#B875F5', Z:'#F45370',
} satisfies Record<Kind,string>
export const CELL_COLORS: Record<NonNullable<Cell>,string> = {
  ...PIECE_COLORS,G:'#76869b',zone:'#ffda78',foundation:'#784da5',
}

type Motif = (ctx:CanvasRenderingContext2D)=>void
type BoardTheme = {shade:string; frame:readonly [string,string]; motif:Motif}
const line = (ctx:CanvasRenderingContext2D,x:number,y:number,...rest:number[]) => {
  ctx.beginPath()
  ctx.moveTo(x,y)
  for (let i=0;i<rest.length;i+=2) ctx.lineTo(rest[i],rest[i+1])
  ctx.stroke()
}
const ring = (ctx:CanvasRenderingContext2D,x:number,y:number,r:number,start=0,end=Math.PI*2) => {
  ctx.beginPath()
  ctx.arc(x,y,r,start,end)
  ctx.stroke()
}
const flare = (ctx:CanvasRenderingContext2D,x:number,y:number,r:number) => {
  line(ctx,x-r,y,x+r,y)
  line(ctx,x,y-r,x,y+r)
}
const THEMES = {
  volt:{shade:'#151017',frame:['#42212a','#1c1824'],motif:ctx=>{
    line(ctx,2,9,6,9,10,5,18,5,21,2)
    line(ctx,3,13,10,13,14,9,21,9)
    line(ctx,11,21,16,16,21,16)
    ctx.fillRect(4,7.8,2,2); ctx.fillRect(17,4,2,2); ctx.fillRect(20,15,2,2)
  }},
  nix:{shade:'#0d1823',frame:['#244050','#142a3d'],motif:ctx=>{
    line(ctx,2,5,11,2,22,7,15,15,9,21,2,13,2,5)
    line(ctx,2,5,9,8,11,2)
    line(ctx,2,13,9,8,15,15,22,7)
    line(ctx,15,15,20,22)
  }},
  pix:{shade:'#0b1a1d',frame:['#153f3c','#16272f'],motif:ctx=>{
    line(ctx,3,9,3,4,11,4); line(ctx,21,15,21,21,14,21)
    for (const [x,y,s] of [[6,7,3],[10,8,2],[13,6,4],[15,14,2],[18,12,3],[10,16,2]]) ctx.fillRect(x,y,s,s)
    line(ctx,2,11,22,11)
  }},
  astra:{shade:'#151126',frame:['#392c55','#221d3b'],motif:ctx=>{
    ctx.beginPath()
    ctx.ellipse(12,12,10,4,-.55,0,Math.PI*2)
    ctx.stroke()
    ring(ctx,12,12,7,.25,4.7)
    flare(ctx,17,5,2)
    ctx.fillRect(6,7,1,1); ctx.fillRect(19,16,1,1); ctx.fillRect(9,19,1,1)
  }},
  blaze:{shade:'#211510',frame:['#4b2b1b','#29201d'],motif:ctx=>{
    line(ctx,2,8,8,8,11,3,21,3)
    line(ctx,22,14,16,14,13,20,9,20)
    line(ctx,3,12,8,12); line(ctx,3,14,8,14); line(ctx,3,16,8,16)
    ring(ctx,19,18,1.5); ring(ctx,5,5,1.5)
  }},
  pengu:{shade:'#161427',frame:['#3b295b','#25203d'],motif:ctx=>{
    ring(ctx,11,11,8,.6,5.3)
    ctx.beginPath()
    ctx.moveTo(16,4); ctx.quadraticCurveTo(7,13,18,16); ctx.stroke()
    flare(ctx,19,7,2)
    line(ctx,14,20,16,18,18,20,16,22,14,20)
  }},
  kira:{shade:'#211226',frame:['#522941','#271e43'],motif:ctx=>{
    line(ctx,2,12,8,5,17,5,22,2)
    line(ctx,2,16,10,8,17,8)
    ctx.beginPath()
    ctx.moveTo(11,21); ctx.quadraticCurveTo(16,12,22,11); ctx.stroke()
    line(ctx,16,16,17,13,19,15,21,13,22,16,20,18,17,18,16,16)
  }},
} satisfies Record<CharacterId,BoardTheme>

export function boardThemeStyle(id:CharacterId) {
  const [primary,accent] = CHARACTERS[id].colors
  const [metal,base] = THEMES[id].frame
  return `--character-color:${primary};--theme-accent:${accent};--theme-metal:${metal};--theme-base:${base}`
}

function motif(ctx:CanvasRenderingContext2D,id:CharacterId,x:number,y:number,size:number,color:string,weight=1) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(size/24,size/24)
  ctx.strokeStyle = ctx.fillStyle = color
  ctx.lineWidth = weight
  ctx.lineJoin = 'round'
  THEMES[id].motif(ctx)
  ctx.restore()
}

const backgrounds = new Map<string,HTMLCanvasElement>()
export function boardBackground(id:CharacterId,width:number,height:number,cell:number,hidden:number) {
  const key = `${id}:${width}:${height}:${cell}:${hidden}`
  const cached = backgrounds.get(key)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const [primary,accent] = CHARACTERS[id].colors
  const gradient = ctx.createLinearGradient(0,0,width,height)
  gradient.addColorStop(0,THEMES[id].shade)
  gradient.addColorStop(.62,'#0a101a')
  gradient.addColorStop(1,THEMES[id].shade)
  ctx.fillStyle = gradient
  ctx.fillRect(0,0,width,height)
  ctx.fillStyle = primary+'17'
  ctx.fillRect(0,0,width,hidden*cell)
  motif(ctx,id,width*.14,height*.34,width*.72,primary+'1c',.38)
  motif(ctx,id,width*.04,height*.20,width*.20,accent+'34',1)
  motif(ctx,id,width*.76,height*.89,width*.20,accent+'34',1)
  ctx.strokeStyle = '#a8c1e61c'
  ctx.beginPath()
  for (let x=cell;x<width;x+=cell) { ctx.moveTo(x+.5,0); ctx.lineTo(x+.5,height) }
  for (let y=cell;y<height;y+=cell) { ctx.moveTo(0,y+.5); ctx.lineTo(width,y+.5) }
  ctx.stroke()
  ctx.fillStyle = accent+'64'
  ctx.fillRect(0,hidden*cell,width,1)
  backgrounds.set(key,canvas)
  return canvas
}

const marks:Record<Kind,number[]> = {
  I:[0,0,4,0], J:[0,0,0,3,4,3], L:[0,3,4,3,4,0], O:[0,0,4,0,4,3,0,3,0,0],
  S:[0,3,1,1,3,1,4,0], T:[0,0,4,0,2,0,2,3], Z:[0,0,1,1,3,1,4,3],
}
const tiles = new Map<string,HTMLCanvasElement>()
export function boardTile(ctx:CanvasRenderingContext2D,id:CharacterId,cell:NonNullable<Cell>,x:number,y:number,size:number,ghost=false) {
  const key = `${id}:${cell}:${size}:${ghost}`
  let tile = tiles.get(key)
  if (!tile) {
    tile = document.createElement('canvas')
    tile.width = tile.height = size
    const paint = tile.getContext('2d')!
    const color = CELL_COLORS[cell]
    if (ghost) {
      paint.fillStyle = color+'28'
      paint.strokeStyle = color+'d9'
      paint.fillRect(2,2,size-4,size-4)
      paint.strokeRect(2.5,2.5,size-5,size-5)
      if (cell in PIECE_COLORS) motif(paint,id,4,4,size-8,color+'3d',.7)
    } else {
      paint.fillStyle = color
      paint.fillRect(1,1,size-2,size-2)
      paint.fillStyle = '#ffffff54'
      paint.fillRect(2,2,size-4,Math.max(1,size/13))
      paint.fillStyle = '#07112058'
      paint.fillRect(2,size-3,size-4,1)
      if (cell in PIECE_COLORS) {
        motif(paint,id,2,2,size-4,'#15132375',1.15)
        motif(paint,id,2.35,2.55,size-4,'#ffffff65',.55)
        paint.save()
        paint.scale(size/24,size/24)
        paint.translate(3,17)
        paint.strokeStyle = '#0d14299c'
        const [mx,my,...rest] = marks[cell as Kind]
        paint.fillStyle = '#ffffff6a'
        paint.fillRect(-.5,-.75,5,4.75)
        line(paint,mx,my,...rest)
        paint.restore()
      } else if (cell==='foundation') {
        paint.strokeStyle = '#dec2ff'
        line(paint,6,size-5,size-5,6)
      }
    }
    tiles.set(key,tile)
  }
  ctx.drawImage(tile,x,y)
}
