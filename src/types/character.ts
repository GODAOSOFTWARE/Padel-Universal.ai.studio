export type ArchetypeId = "striker" | "tactician" | "wallmaster" | "champion";

export type CourtSide = "Слева (Revés)" | "Справа (Drive)";
export type DominantHand = "Правша" | "Левша";
export type PlayStyle =
  | "Агрессивный финишер"
  | "Тактик у сетки"
  | "Стена у стекла"
  | "Универсал";

export type RacketShape = "Круглая" | "Капля" | "Ромб";
export type CoreType = "EVA Soft" | "Multi-EVA" | "EVA Hard";
export type FaceMaterial =
  | "Стекловолокно"
  | "Карбон 3K"
  | "Карбон 12K"
  | "Карбон 18K";
export type ShoeSole = "Clay (Ёлочка)" | "Omni (Точки)" | "Гибрид Pro";
export type GripSetup =
  | "Comfort + защита обода"
  | "Tacky Pro"
  | "Двойной овергрип";

export type RockstarAccent = "pink" | "teal" | "lime" | "amber";

export interface CharacterProfile {
  nickname: string;
  homeClub: string;
  archetypeId: ArchetypeId;
  courtSide: CourtSide;
  dominantHand: DominantHand;
  playStyle: PlayStyle;
  racketShape: RacketShape;
  coreType: CoreType;
  faceMaterial: FaceMaterial;
  shoeSole: ShoeSole;
  gripSetup: GripSetup;
  accent: RockstarAccent;
}

export interface CharacterStats {
  power: number;
  control: number;
  netPlay: number;
  glassDefense: number;
  agility: number;
}
