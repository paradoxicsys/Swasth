// How far somebody is turned away from the camera, from MediaPipe's points in metres. It never judges form.

/** One of MediaPipe's 33 world points: metres from the middle of the hips, y down, z away from the camera. */
export interface World { x: number; y: number; z: number; visibility: number }

/** 0 is facing the camera, 90 is side-on, 180 is the back. null when it is not sure. */
export function turned(_world: readonly World[] | null): number | null { return null }
