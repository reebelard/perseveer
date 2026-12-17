/** What the day tells the world (kept from the old 3D world module when it left in package 8). */
export interface DayLight { musts: number; mustsTotal: number; extras: number; extrasTotal: number; won: boolean; fuel?: number }
export interface Mark { key: string; kind: 'must' | 'extra' | 'food' }
export type Phase = 'dark' | 'day';
