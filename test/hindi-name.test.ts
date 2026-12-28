import { expect, it } from 'vitest'
import { samplePlan } from '../src/shared/sample.ts'
import { ownName } from '../src/shared/library.ts'

it('gives a Hindi name only in Hindi, and only to a movement it recognises', () => {
  const [knee, slides] = samplePlan().exercises
  expect(ownName(knee!, 'hi-IN')).toBe('बैठकर घुटना सीधा करना')
  expect(ownName(slides!, 'hi-IN')).toBe('एड़ी खिसकाना')
  expect(ownName(knee!, 'en-IN')).toBeNull()
  expect(ownName(knee!, 'kn-IN')).toBeNull()
  // A different exercise must keep the sheet's own words rather than borrow a name.
  expect(ownName({ ...knee!, name: 'Wall walk', instruction_text: 'Walk your fingers up the wall.' }, 'hi-IN')).toBeNull()
})
