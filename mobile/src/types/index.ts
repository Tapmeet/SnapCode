export type CapturedPhoto = {
  id: string;
  uri: string;
  width?: number;
  height?: number;
};

export type SolveResponse = {
  answer: string;
  model: string;
  imageCount: number;
};
