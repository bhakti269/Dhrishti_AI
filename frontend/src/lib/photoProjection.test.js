import { expect, it } from 'vitest'
import { detectedCorners, projector, validCorners } from './photoProjection.js'

const form = { x: {min:'-2', max:'6'}, y: {min:'10', max:'30'} }
const bounds = [20,10,180,90]
const corners = [[20,90],[180,90],[180,10],[20,10]]

it('uses the detected image grid only with marker evidence', () => {
  expect(detectedCorners({reason:'markers',bounds},200,100)).toEqual(corners)
  expect(detectedCorners({reason:'scale',bounds},200,100)).toBeNull()
  expect(detectedCorners({reason:'ambiguous',bounds},200,100)).toBeNull()
  expect(detectedCorners({reason:'markers',bounds},100,100)).toBeNull()
})

it('uses nonzero minima, reversed image y, decimal commas and rejects incomplete coordinates', () => {
  const project = projector(corners, form)
  expect(project({x:'-2',y:10})).toEqual([20,90])
  expect(project({x:'2,5',y:20})).toEqual([110,50])
  expect(project({x:6,y:30})).toEqual([180,10])
  expect(project({x:'',y:20})).toBeNull()
  expect(project({x:8,y:20})).toBeNull()
  expect(projector(corners, {...form, x:{min:2,max:2}})).toBeNull()
})

it('maps the centre to the intersection of the diagonals under perspective', () => {
  const quad = [[0,90],[180,90],[135,0],[45,0]]
  expect(validCorners(quad,180,90)).toBe(true)
  const project = projector(quad, form)
  expect(project({x:2,y:20})).toEqual([90,30])
  expect(project({x:6,y:30})).toEqual([135,0])
})

it('rejects degenerate, misordered and crossed anchors', () => {
  for (const order of [[0,1,1,3],[0,2,1,3],[3,2,1,0],[2,3,0,1]]) {
    expect(validCorners(order.map(i => corners[i]),200,100)).toBe(false)
  }
  expect(validCorners(corners,4000,2000)).toBe(false)
})
