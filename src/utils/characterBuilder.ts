import type {
  ArchetypeId,
  CharacterProfile,
  CharacterStats,
  RockstarAccent,
} from "../types/character";
import strikerImg from "../assets/images/rs_char_striker_1797509396750.jpg";
import tacticianImg from "../assets/images/rs_char_tactician_1797509397644.jpg";
import wallmasterImg from "../assets/images/rs_char_wallmaster_1797509397819.jpg";
import championImg from "../assets/images/rs_char_champion_1797509399335.jpg";

const CHARACTER_STORAGE_KEY = "padel_universal_character_v1";

export interface ArchetypeMeta {
  id: ArchetypeId;
  name: string;
  role: string;
  summary: string;
  image: string;
  baseStats: CharacterStats;
}

export const ARCHETYPES: ArchetypeMeta[] = [
  {
    id: "striker",
    name: "Виктор «Смэшер»",
    role: "Атака · Задний угол / Сетка",
    summary: "Резкий выход к сетке и завершающий смэш в три метра.",
    image: strikerImg,
    baseStats: { power: 78, control: 62, netPlay: 76, glassDefense: 58, agility: 72 },
  },
  {
    id: "tactician",
    name: "Алина «Драйв»",
    role: "Контроль темпа · Правый квадрат",
    summary: "Точная бандеха, глубокие свечи и холодный расчёт розыгрыша.",
    image: tacticianImg,
    baseStats: { power: 62, control: 82, netPlay: 74, glassDefense: 74, agility: 76 },
  },
  {
    id: "wallmaster",
    name: "Макс «Стекло»",
    role: "Оборона · Контратака",
    summary: "Читает отскок от двойного стекла и переводит защиту в атаку.",
    image: wallmasterImg,
    baseStats: { power: 60, control: 76, netPlay: 66, glassDefense: 86, agility: 80 },
  },
  {
    id: "champion",
    name: "Кира «Прайм»",
    role: "Универсал · Турнирный лидер",
    summary: "Сбалансированный прессинг и быстрая смена ритма в ключевых геймах.",
    image: championImg,
    baseStats: { power: 74, control: 74, netPlay: 80, glassDefense: 70, agility: 78 },
  },
];

export const ROCKSTAR_ACCENTS: Record<
  RockstarAccent,
  { label: string; hex: string; softBg: string; border: string }
> = {
  pink: {
    label: "Неон Розовый",
    hex: "#ff3d95",
    softBg: "rgba(255, 61, 149, 0.14)",
    border: "rgba(255, 61, 149, 0.45)",
  },
  teal: {
    label: "Бирюзовый корт",
    hex: "#2bb8bc",
    softBg: "rgba(43, 184, 188, 0.16)",
    border: "rgba(43, 184, 188, 0.5)",
  },
  lime: {
    label: "Лайм Про",
    hex: "#89d95b",
    softBg: "rgba(137, 217, 91, 0.15)",
    border: "rgba(137, 217, 91, 0.48)",
  },
  amber: {
    label: "Закат Оранж",
    hex: "#ff9a3c",
    softBg: "rgba(255, 154, 60, 0.15)",
    border: "rgba(255, 154, 60, 0.48)",
  },
};

export const DEFAULT_CHARACTER: CharacterProfile = {
  nickname: "Player One",
  homeClub: "Падел Универсал · Главный корт",
  archetypeId: "striker",
  courtSide: "Слева (Revés)",
  dominantHand: "Правша",
  playStyle: "Агрессивный финишер",
  racketShape: "Капля",
  coreType: "Multi-EVA",
  faceMaterial: "Карбон 12K",
  shoeSole: "Гибрид Pro",
  gripSetup: "Tacky Pro",
  accent: "pink",
};

export function loadCharacterProfile(): CharacterProfile {
  try {
    const raw = localStorage.getItem(CHARACTER_STORAGE_KEY);
    if (!raw) return DEFAULT_CHARACTER;
    const parsed = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_CHARACTER;
    return { ...DEFAULT_CHARACTER, ...parsed };
  } catch {
    return DEFAULT_CHARACTER;
  }
}

export function saveCharacterProfile(profile: CharacterProfile): void {
  try {
    localStorage.setItem(CHARACTER_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage errors
  }
}

function clampStat(val: number): number {
  return Math.max(35, Math.min(99, Math.round(val)));
}

export function computeCharacterStats(profile: CharacterProfile): CharacterStats {
  const archetype =
    ARCHETYPES.find((a) => a.id === profile.archetypeId) ?? ARCHETYPES[0];
  const stats: CharacterStats = { ...archetype.baseStats };

  // Racket shape modifiers
  if (profile.racketShape === "Круглая") {
    stats.control += 12;
    stats.glassDefense += 8;
    stats.power -= 6;
  } else if (profile.racketShape === "Капля") {
    stats.power += 5;
    stats.control += 5;
    stats.netPlay += 4;
  } else if (profile.racketShape === "Ромб") {
    stats.power += 14;
    stats.netPlay += 7;
    stats.control -= 7;
  }

  // Core modifiers
  if (profile.coreType === "EVA Soft") {
    stats.control += 6;
    stats.glassDefense += 5;
  } else if (profile.coreType === "Multi-EVA") {
    stats.power += 4;
    stats.control += 4;
  } else if (profile.coreType === "EVA Hard") {
    stats.power += 8;
    stats.netPlay += 5;
    stats.glassDefense -= 4;
  }

  // Face material modifiers
  if (profile.faceMaterial === "Стекловолокно") {
    stats.control += 7;
    stats.glassDefense += 4;
    stats.power -= 3;
  } else if (profile.faceMaterial === "Карбон 3K") {
    stats.control += 5;
    stats.netPlay += 3;
  } else if (profile.faceMaterial === "Карбон 12K") {
    stats.power += 6;
    stats.netPlay += 5;
  } else if (profile.faceMaterial === "Карбон 18K") {
    stats.power += 9;
    stats.control += 2;
  }

  // Shoe sole modifiers
  if (profile.shoeSole === "Clay (Ёлочка)") {
    stats.glassDefense += 5;
    stats.agility += 4;
  } else if (profile.shoeSole === "Omni (Точки)") {
    stats.agility += 7;
    stats.netPlay += 3;
  } else if (profile.shoeSole === "Гибрид Pro") {
    stats.agility += 8;
    stats.glassDefense += 4;
    stats.netPlay += 4;
  }

  // Grip modifiers
  if (profile.gripSetup === "Comfort + защита обода") {
    stats.control += 3;
    stats.glassDefense += 3;
  } else if (profile.gripSetup === "Tacky Pro") {
    stats.netPlay += 4;
    stats.power += 2;
  } else if (profile.gripSetup === "Двойной овергрип") {
    stats.power += 3;
    stats.control += 2;
  }

  // Play style & court side nuances
  if (profile.courtSide === "Слева (Revés)") {
    stats.power += 3;
    stats.netPlay += 2;
  } else {
    stats.control += 3;
    stats.glassDefense += 2;
  }

  if (profile.playStyle === "Агрессивный финишер") {
    stats.power += 5;
    stats.netPlay += 4;
  } else if (profile.playStyle === "Тактик у сетки") {
    stats.netPlay += 6;
    stats.control += 4;
  } else if (profile.playStyle === "Стена у стекла") {
    stats.glassDefense += 7;
    stats.control += 3;
  } else if (profile.playStyle === "Универсал") {
    stats.agility += 4;
    stats.control += 3;
    stats.power += 2;
  }

  return {
    power: clampStat(stats.power),
    control: clampStat(stats.control),
    netPlay: clampStat(stats.netPlay),
    glassDefense: clampStat(stats.glassDefense),
    agility: clampStat(stats.agility),
  };
}

export function getLoadoutSummary(profile: CharacterProfile): {
  balanceLabel: string;
  sweetSpotLabel: string;
  synergyNote: string;
} {
  const balanceLabel =
    profile.racketShape === "Круглая"
      ? "Низкий (в ручку)"
      : profile.racketShape === "Капля"
        ? "Средний (универсальный)"
        : "Высокий (в голову)";

  const sweetSpotLabel =
    profile.racketShape === "Круглая"
      ? "Широкий · прощает неточности"
      : profile.racketShape === "Капля"
        ? "Сбалансированный · центр-верх"
        : "Компактный · требует точного контакта";

  const isHardBuild =
    profile.racketShape === "Ромб" &&
    profile.coreType === "EVA Hard" &&
    (profile.faceMaterial === "Карбон 12K" ||
      profile.faceMaterial === "Карбон 18K");

  const synergyNote = isHardBuild
    ? "Жёсткая атакующая сборка: максимальный вынос мяча на смэше, но требует уверенного тайминга и разминки локтя."
    : profile.racketShape === "Круглая" && profile.coreType === "EVA Soft"
      ? "Максимальный контроль и мягкий отскок от стекла: идеально для стабильной обороны и комфорта кисти."
      : "Сбалансированная турнирная сборка для уверенного выхода к сетке и стабильной игры от задней стены.";

  return { balanceLabel, sweetSpotLabel, synergyNote };
}

export function buildCharacterReviewPrompt(
  profile: CharacterProfile,
  stats: CharacterStats,
): string {
  return [
    `Оцени мою сборку персонажа в личном кабинете Падел Универсал:`,
    `Позиция: ${profile.courtSide}, рука: ${profile.dominantHand}, стиль: ${profile.playStyle}.`,
    `Сборка экипировки: ракетка формы «${profile.racketShape}», сердечник ${profile.coreType}, покрытие ${profile.faceMaterial}, обувь с подошвой ${profile.shoeSole}, намотка — ${profile.gripSetup}.`,
    `Текущий баланс характеристик: Мощь ${stats.power}, Контроль ${stats.control}, Сетка ${stats.netPlay}, Стекло ${stats.glassDefense}, Маневренность ${stats.agility}.`,
    `Подскажи сильные стороны этой сборки, слабые места и 2 конкретных тактических совета для следующего матча.`,
  ].join(" ");
}
