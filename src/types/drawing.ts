export type DrawingToolMode = 'cursor' | 'pen' | 'highlighter' | 'laser';

export type DrawingColor = '#EF4444' | '#3B82F6' | '#10B981' | '#F59E0B' | '#FFFFFF' | '#000000';

export interface Point {
  x: number;
  y: number;
}

export interface PathStroke {
  id: string;
  slideIndex: number;
  tool: 'pen' | 'highlighter';
  color: DrawingColor;
  size: number;
  points: Point[];
}

export interface LaserPointerPosition {
  x: number; // 0 to 1 normalized
  y: number; // 0 to 1 normalized
  active: boolean;
}
