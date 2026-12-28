import { expect, it } from 'vitest'
import { render } from '../src/shared/lines.ts'
import { samplePlan } from '../src/shared/sample.ts'
import { agreedName, ownName } from '../src/shared/library.ts'

it('gives a Hindi name only in Hindi, and only to a movement it recognises', () => {
  const [knee, slides] = samplePlan().exercises
  expect(ownName(knee!, 'hi-IN')).toBe('बैठकर घुटना सीधा करना')
  expect(ownName(slides!, 'hi-IN')).toBe('एड़ी खिसकाना')
  expect(ownName(knee!, 'en-IN')).toBeNull()
  expect(ownName(knee!, 'kn-IN')).toBeNull()
  // A different exercise must keep the sheet's own words rather than borrow a name.
  expect(ownName({ ...knee!, name: 'Wall walk', instruction_text: 'Walk your fingers up the wall.' }, 'hi-IN')).toBeNull()
})
it('uses our name only for a picture the user has said yes to', () => {
  const shoulder = { ...samplePlan().exercises[0]!, id: 'x', name: 'Shoulder flexion', side: 'left' as const, instruction_text: null, precautions_text: null, source_text: null }
  expect(agreedName(shoulder, 'hi-IN', ['x'])).toBe('हाथ सामने से ऊपर उठाना')
  expect(agreedName(shoulder, 'hi-IN', [])).toBeNull()
  expect(render({ kind: 'instruction' }, shoulder, 'hi-IN', ['x'])).toContain('हाथ सामने से ऊपर उठाना')
  expect(render({ kind: 'instruction' }, shoulder, 'hi-IN', [])).toMatch(/^Shoulder flexion\./)
})
