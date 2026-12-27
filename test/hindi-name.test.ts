import { expect, it } from 'vitest'
import { samplePlan } from '../src/shared/sample.ts'
import { hindiName } from '../src/web/Library.tsx'

it('gives a Hindi name only in Hindi, and only to a movement it recognises', () => {
  const [knee, slides] = samplePlan().exercises
  expect(hindiName(knee!, 'hi-IN')).toBe('बैठकर घुटना सीधा करना')
  expect(hindiName(slides!, 'hi-IN')).toBe('एड़ी खिसकाना')
  expect(hindiName(knee!, 'en-IN')).toBeNull()
  expect(hindiName(knee!, 'kn-IN')).toBeNull()
  // A different exercise must keep the sheet's own words rather than borrow a name.
  expect(hindiName({ ...knee!, name: 'Wall walk', instruction_text: 'Walk your fingers up the wall.' }, 'hi-IN')).toBeNull()
})
