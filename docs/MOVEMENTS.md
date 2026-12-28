# Where the movements come from

Each figure follows a published patient guide. `test/figure.test.ts` and `test/poses.test.ts` measure both people against these amounts.
**No physiotherapist has reviewed the figures yet.** The user's own sheet always comes first.

## Holds

`HOLDS` in `src/shared/moves.ts` says whether a guide holds the end position. It only decides if the box for a hold is shown and which hint stands beside it. The user's own sheet always comes first, and no number is ever filled in. Read on 28 December 2026.

| Guide | Holds, in seconds | No hold in that guide |
|---|---|---|
| NHS sitting, flexibility, balance and strength exercises | Neck rotation 5, neck side bend 5, upper body twist 5, side bends 2, one leg stand 5 to 10 | Seated marching, ankle stretch, wall push ups, mini squats, sit to stand, calf raises |
| AAOS knee, hip, spine and shoulder programs | Squat 5, straight leg raise 5, seated knee extension 5, hamstring curl 5, prone leg raise 5, calf stretch 30, lying hamstring stretch 30 to 60, side lying leg raise 5, clamshell 5, bridge 15, bird dog 15, knee to chest 5, kneeling back stretch 5, elbow bend 2, crossover arm stretch 30 | Pendulum, prone hip extension |
| AAOS knee and hip replacement guides | Quad set 5 to 10, standing knee raise and hip extension 2 or 3 counts | Ankle pumps, standing hip abduction, lying hip abduction |
| Cambridge University Hospitals | Shoulder blade squeeze 10 | Heel slides, short arc quads, wall walk, forward arm raise, shoulder extension, assisted shoulder flexion, pelvic tilt |
| King's College Hospital | Cat camel 3 to 5, knee rolls 3 to 5, double knee to chest 5 to 10 | Pelvic tilt |

Guides differ: the NHS says up to 5 seconds for the seated knee extension and Cambridge gives none, and the NHS gives none for the calf stretch. No number was found for the seated heel raise, neck flexion, side arm raise, shoulder external rotation or prone press up.

| Movement | What the guide says | What we draw |
|---|---|---|
| Squat | Feet shoulder distance apart, hands may reach in front, chest lifted, hips down about 10 inches, weight in the heels ([AAOS knee program](https://orthoinfo.aaos.org/en/recovery/knee-conditioning-program/)). Partial squat: no lower than 90° ([AAOS arthroscopy guide](https://orthoinfo.aaos.org/en/recovery/knee-arthroscopy-exercise-guide)) | Hips down 23 to 28 cm, knees no lower than 90°, back leaning under 35°, feet flat |
| Straight leg raise | Other knee bent, foot about 12 inches from the floor ([AAOS arthroscopy guide](https://orthoinfo.aaos.org/en/recovery/knee-arthroscopy-exercise-guide)) | Foot rises 30 cm, knee straight |
| Knee to chest | Grasp the knee or shin, spine to the floor ([AAOS spine program](https://orthoinfo.aaos.org/en/recovery/spine-conditioning-program/)) | Hands close over the shin just below the knee, and the hips roll back a little. The other knee stays bent, which is our choice |
| Heel slide | Start with legs flat, slide the foot towards the buttocks, heel on the bed ([AAOS knee replacement guide](https://orthoinfo.aaos.org/en/recovery/total-knee-replacement-exercise-guide/)) | Heel stays down throughout |
| Ankle pump | Lying or sitting, foot up and down at the ankle (same guide) | Lying, only the feet move |
| Seated knee extension | Sit on a chair, straighten until the leg is fully straight, lower slowly ([Cambridge University Hospitals](https://cuh.nhs.uk/patient-information/early-knee-exercises)) | From 90° to straight, thigh still |
| Seated heel raise | No published source checked yet | Toes stay down, both heels lift |
| Pelvic tilt | On the back, knees bent, slight arch, then tilt until the low back touches the surface ([King's College Hospital, PDF](https://www.kch.nhs.uk/wp-content/uploads/2023/01/pl-950.1-lower-back-pain.pdf)) | Pelvis turns back 10 to 20°, chest and feet still. Arms at the sides, which is our choice |
| Bridge | On the back, knees bent, arms at the sides, lift the hips ([AAOS spine program](https://orthoinfo.aaos.org/en/recovery/spine-conditioning-program/), [Cambridge](https://www.cuh.nhs.uk/patient-information/back-mobility-exercises/)) | Hips rise until knees, hips and shoulders are in line |
| Cat camel | Hands under shoulders, round the back up, then relax to neutral (King's, same PDF) | Hands and knees fixed, back rounds and returns. We do not draw a deep sag |
| Pendulum | Lean forward, one hand on a table, swing the other arm forward and back ([AAOS shoulder program](https://www.orthoinfo.org/recovery/rotator-cuff-and-shoulder-conditioning-program)) | Forward and back only. Circles and side to side show words |
| Wall walk | Facing the wall, walk the fingers up as high as possible, then down ([Cambridge](https://www.cuh.nhs.uk/patient-information/shoulder-range-of-movement-exercises-active/)) | The hand slides up; single finger steps are not drawn |
| Shoulder blade squeeze | Blades drawn back and down, sitting tall ([Cambridge](https://www.cuh.nhs.uk/patient-information/scapular-stabilisation-exercises)) | Standing, arms at the sides, shoulders go back and not up |
| Sit to stand | Edge of the chair, feet hip-width apart, lean slightly forwards, stand slowly with the legs and not the arms ([NHS](https://www.nhs.uk/live-well/exercise/strength-exercises/)) | Leans forward first, then rises. The arms reach forward for balance, which is our choice |
| Standing calf raise | Hands on the back of a chair, lift both heels, slow and controlled ([NHS](https://www.nhs.uk/live-well/exercise/strength-exercises/)) | Both heels lift, toes flat, knees straight. One-leg and step versions show words |
| Standing hamstring curl | Hold a chair, raise the heel towards the ceiling, knees close together ([AAOS knee program](https://orthoinfo.aaos.org/en/recovery/knee-conditioning-program/)) | To about a right angle, knees side by side |
| Quad set | Lying or sitting, tighten the thigh and try to straighten the knee ([AAOS knee replacement guide](https://orthoinfo.aaos.org/en/recovery/total-knee-replacement-exercise-guide/)) | Lying, a slightly bent knee straightens. With a towel or sitting shows words |
| Standing knee raise | Hold something firm, lift the leg, knee no higher than the waist ([AAOS hip replacement guide](https://orthoinfo.aaos.org/en/recovery/total-hip-replacement-exercise-guide/)) | Knee stays just below the hip, one hand on a chair |
| Standing hip abduction | Hip, knee and foot pointing forward, body straight, lift the straight leg to the side (same guide) | About 27°, seen from behind |
| Standing hip extension | Lift the leg backward slowly, back straight (same guide) | About 23°, no lean |
| Bird dog | On hands and knees, one arm out at shoulder height, then the opposite leg straight out, back flat, then the other side ([AAOS spine program](https://orthoinfo.aaos.org/en/recovery/spine-conditioning-program/)) | Arm and leg move together, and the sides take turns |
| Forward arm raise | Sit or stand, lift the arm up with the thumb leading ([Cambridge](https://www.cuh.nhs.uk/patient-information/shoulder-range-of-movement-exercises/)) | Standing, straight arm to beside the ear |
| Neck rotation | Sit upright, shoulders down, turn the head slowly to one side, then the other ([NHS](https://www.nhs.uk/live-well/exercise/sitting-exercises/)) | About 54° each way, shoulders still, sides take turns unless the sheet names one |
| Seated marching | Upright, off the back of the chair, hold the sides, lift a bent knee ([NHS sitting](https://www.nhs.uk/live-well/exercise/sitting-exercises/)) | Thigh lifts about 29°, back still, sides take turns |
| Seated ankle stretch | Hold the chair, leg straight with the foot off the floor, point the toes away and then back ([NHS sitting](https://www.nhs.uk/live-well/exercise/sitting-exercises/)) | Only the foot moves |
| Neck side bend | Tilt the head slowly to the side while holding the shoulder down with the other hand ([NHS flexibility](https://www.nhs.uk/live-well/exercise/flexibility-exercises/)) | About 34° each way. The hands stay in the lap, which is our choice |
| Neck flexion | Head rolls bring the chin toward the chest ([AAOS spine program](https://orthoinfo.aaos.org/en/recovery/spine-conditioning-program/)) | Only the forward part, about 39° |
| Upper body twist | Feet flat, arms crossed to the shoulders, turn without moving the hips ([NHS sitting](https://www.nhs.uk/live-well/exercise/sitting-exercises/)) | About 40° each way, hips and feet still |
| Side arm raise | No published source checked yet | A straight arm to shoulder height and no higher |
| Shoulder extension | Standing, move the arm backwards ([Cambridge](https://www.cuh.nhs.uk/patient-information/shoulder-range-of-movement-exercises-active/)) | About 40° behind, no lean |
| Elbow bend | Elbow close to the side, bring the hand up ([AAOS shoulder program](https://orthoinfo.aaos.org/en/recovery/rotator-cuff-and-shoulder-conditioning-program)) | No weight. Upper arm still |
| Shoulder external rotation | Sitting, elbows at 90° and tight to the sides, turn the hand out ([Cambridge](https://www.cuh.nhs.uk/patient-information/shoulder-range-of-movement-exercises-active/)) | Elbow stays at a right angle by the side |
| Crossover arm stretch | Pull one arm across the chest, holding at the upper arm ([AAOS shoulder program](https://orthoinfo.aaos.org/en/recovery/rotator-cuff-and-shoulder-conditioning-program)) | Held above the elbow |
| Mini squats | Hands on the back of a chair, feet hip-width apart, bend a little, back straight ([NHS strength](https://www.nhs.uk/live-well/exercise/strength-exercises/)) | Hips down 6 to 16 cm, knees no further than the toes |
| Wall push ups | Arm's length from the wall, hands at chest level, back straight, elbows by the sides ([NHS strength](https://www.nhs.uk/live-well/exercise/strength-exercises/)) | Heels to shoulders stay in one line, feet flat |
| One leg stand | Hold on lightly, lift one leg, hips level, standing leg slightly bent ([NHS balance](https://www.nhs.uk/live-well/exercise/balance-exercises/)) | Both hands on a chair, sides take turns. If the sheet names a leg we show words, because it could mean either one |
| Calf stretch | Hands on a wall, front knee bent, back leg straight, both heels down ([NHS flexibility](https://www.nhs.uk/live-well/exercise/flexibility-exercises/)) | Back knee straight, both feet flat |
| Side bends | Feet hip-width apart, slide an arm down the side ([NHS flexibility](https://www.nhs.uk/live-well/exercise/flexibility-exercises/)) | Straight sideways, legs still, sides take turns |
| Double knee to chest | Bring both knees to the chest ([Cambridge](https://www.cuh.nhs.uk/patient-information/back-mobility-exercises/)) | Hands on the shins just below the knees, head and shoulders down |
| Lying hip abduction | Slide the leg out to the side and back ([AAOS hip replacement guide](https://orthoinfo.aaos.org/en/recovery/total-hip-replacement-exercise-guide/)) | Straight leg, 20 to 35° out, toes up |
| Lying hamstring stretch | Both knees bent, lift one, clasp behind the thigh, straighten ([AAOS knee program](https://orthoinfo.aaos.org/en/recovery/knee-conditioning-program/)) | The thigh stays still. We do not draw the pull towards the head |
| Knee rolls | Knees together and bent, roll them to the side, upper trunk still ([Cambridge](https://www.cuh.nhs.uk/patient-information/back-mobility-exercises/)) | Shoulders stay down, sides take turns |
| Short arc quads | Rolled towel under the knee, straighten and lift the heel ([Cambridge](https://www.cuh.nhs.uk/patient-information/early-knee-exercises/)) | Knee stays on the roll |
| Assisted shoulder flexion | On the back, hold one wrist with the other hand and lift ([Cambridge](https://www.cuh.nhs.uk/patient-information/shoulder-range-of-movement-exercises-active/)) | From the thighs to over the head. The arm is nearly straight, which is our choice |
| Prone leg raise | On the stomach, head on the arms, lift a straight leg, pelvis down ([AAOS knee program](https://orthoinfo.aaos.org/en/recovery/knee-conditioning-program/)) | 15 to 25°, pelvis still. The hands lie beside the head, which is our choice |
| Prone hip extension | On the stomach, pillow under the hips, knee bent, lift the leg ([AAOS hip program](https://orthoinfo.aaos.org/en/recovery/hip-conditioning-program/)) | Knee stays at about 90°, thigh lifts about 17° |
| Prone press up | Hands beneath the shoulders, press up, pelvis and legs relaxed ([Cambridge](https://www.cuh.nhs.uk/patient-information/back-mobility-exercises/)) | Chest rises at least 10 cm, hips and legs still, elbows stay bent |
| Side lying leg raise | Lower knee bent, top leg straight to 45°, do not turn the leg ([AAOS hip program](https://orthoinfo.aaos.org/en/recovery/hip-conditioning-program/)) | Rises to 34 to 47° above level |
| Clamshell | Hips slightly bent, knees about 90°, feet together, lift the top knee, pelvis still ([AAOS hip program](https://orthoinfo.aaos.org/en/recovery/hip-conditioning-program/)) | The guide's head support is drawn as the lower arm under the head |
| Kneeling back stretch | From hands and knees, rock back towards the heels with the arms forward ([AAOS spine program](https://orthoinfo.aaos.org/en/recovery/spine-conditioning-program/)) | Hands and knees stay in place |
