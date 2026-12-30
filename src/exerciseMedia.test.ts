import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { catalog } from './catalog'
import { exerciseFrames } from './exerciseMedia'

it('resolves every card and detail frame, including holds and intermediate poses',()=>{
  for(const item of catalog){
    const frames=exerciseFrames(item.id)
    expect(frames).toHaveLength(item.art?.frames.length ?? 2)
    for(const path of frames){
      expect(path).toMatch(/^\/(exercises|demos)\//)
      expect(readFileSync('public'+path).toString('ascii',8,12),item.id).toBe('WEBP')
    }
  }
})
