export type PlayerLevel =
  | "Новичок"
  | "Любитель"
  | "Продвинутый"
  | "Турнирный игрок";

export type ConsultantTopic =
  | "Подбор ракетки"
  | "Тактика игры"
  | "Правила и счёт"
  | "Тренировки и ОФП"
  | "Корты и турниры";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
  isError?: boolean;
}

export interface StreamCallbacks {
  onSession: (sessionId: string) => void;
  onDelta: (chunk: string) => void;
  onDone: () => void;
  onError: (message: string, code?: string) => void;
}
