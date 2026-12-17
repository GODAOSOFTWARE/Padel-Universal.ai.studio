/**
 * Централизованный словарь Tailwind-классов для Vue-компонентов «Падел Универсал».
 * Каждый ключ отражает конкретный элемент интерфейса для удобного переноса в основной проект.
 */

export const layoutClasses = {
  appShellBase: "relative min-h-screen w-full overflow-x-hidden text-white",
  appShellHomeBackground: "bg-[#070b14]",
  appShellCabinetBackground: "bg-[#070b14]",
  homeHeroImageLayer: "pointer-events-none fixed inset-0",
  homeHeroImage: "h-full w-full object-cover object-center",
  homeHeroFallbackGradient:
    "h-full w-full bg-gradient-to-br from-[#195A42] via-[#0e2a20] to-[#070b14]",
  homeHeroOverlayHorizontal:
    "absolute inset-0 bg-gradient-to-r from-[#070b14]/90 via-[#070b14]/65 to-[#070b14]/35",
  homeHeroOverlayVertical:
    "absolute inset-0 bg-gradient-to-t from-[#070b14]/80 via-transparent to-[#070b14]/55",
  embedPageContainer:
    "flex h-screen flex-col bg-[#F4F5F7] p-3 dark:bg-[#070b14]",
  embedInnerWrapper: "mx-auto flex w-full max-w-3xl flex-1 flex-col",
  embedTopBar: "mb-2 flex items-center justify-between px-1",
  embedThemeToggleButton:
    "inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-[#2a3650] dark:bg-[#121a2e] dark:text-gray-200",
  embedChatSlot: "min-h-0 flex-1",
} as const;

export const logoClasses = {
  wrapper: "inline-flex items-center gap-2.5 whitespace-nowrap shrink-0",
  iconDefault: "h-10 w-10 shrink-0",
  iconCompact: "h-8 w-8 shrink-0",
  wordmarkBase: "font-brush font-bold leading-none tracking-tight",
  wordmarkDefault: "text-3xl sm:text-4xl",
  wordmarkCompact: "text-2xl",
  embedWordmarkColor: "text-[#195A42] dark:text-[#5ECFD2]",
} as const;

export const headerClasses = {
  topBar:
    "relative z-20 mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-5 sm:px-10",
  logoButton:
    "text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0",
  navList: "hidden items-center gap-7 text-sm font-medium text-white/80 md:flex",
  navLink: "transition-colors hover:text-white whitespace-nowrap shrink-0",
  navLinkActiveHome:
    "text-white underline underline-offset-8 decoration-[#89D95B]",
  navLinkActiveCabinet:
    "text-white underline underline-offset-8 decoration-[#ff3d95]",
  primaryStartButton:
    "inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#195A42] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#217355] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#89D95B] whitespace-nowrap shrink-0",
} as const;

export const heroClasses = {
  section:
    "relative z-10 mx-auto flex min-h-[calc(100vh-84px)] max-w-[1280px] flex-col justify-center px-6 pb-16 sm:px-10",
  contentColumn: "max-w-2xl",
  kicker: "text-sm font-semibold tracking-wide text-[#89D95B]",
  headline:
    "mt-4 font-display text-4xl font-semibold leading-[1.12] tracking-tight text-white sm:text-5xl lg:text-[54px] [text-wrap:balance]",
  description:
    "mt-5 max-w-xl text-base leading-relaxed text-gray-200 sm:text-lg",
  actionsRow: "mt-9 flex flex-wrap items-center gap-3.5",
  primaryCtaButton:
    "inline-flex min-h-[50px] items-center gap-2.5 rounded-xl bg-[#195A42] px-7 py-3 text-base font-semibold text-white shadow-lg transition-all hover:bg-[#217355] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#89D95B] whitespace-nowrap shrink-0",
  secondaryCabinetButton:
    "inline-flex min-h-[50px] items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0",
  secondaryEmbedButton:
    "inline-flex min-h-[50px] items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0",
} as const;

export const cabinetClasses = {
  mainWrapper: "relative z-10 min-h-[calc(100vh-84px)]",
  sectionContainer: "relative mx-auto max-w-[1280px] px-6 pt-4 pb-16 sm:px-10",
  layoutGrid: "grid grid-cols-1 items-start gap-8 lg:grid-cols-12",

  // Левая колонка: стеклянная карточка игрока
  leftCardColumn: "lg:col-span-5",
  characterCardShell:
    "overflow-hidden rounded-2xl border border-white/20 bg-[#0b1322]/45 backdrop-blur-xl shadow-[0_24px_64px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-white/10",
  characterPortraitFrame:
    "relative aspect-[3/4] w-full overflow-hidden bg-[#070b14]/45",
  characterPortraitImage:
    "h-full w-full object-cover object-top transition-opacity duration-200",
  characterPortraitFallback:
    "flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1a2744]/80 via-[#121a2e]/80 to-[#070b14]/80 p-8 text-center",
  characterPortraitScrim:
    "pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070b14]/90 via-[#070b14]/25 to-transparent",
  characterPortraitCaption: "absolute right-0 bottom-0 left-0 p-6",
  characterArchetypeMeta: "text-xs font-medium text-gray-200",
  characterNicknameTitle:
    "mt-1 font-display text-2xl font-semibold tracking-tight text-white truncate",
  characterClubSubtitle: "mt-1 text-xs text-gray-200 truncate",
  characterStatsSection: "space-y-5 p-6",
  characterStatsList: "space-y-3",
  characterStatLabelRow: "mb-1 flex items-center justify-between text-xs",
  characterStatLabel: "font-medium text-gray-200",
  characterStatValue: "font-mono-code font-medium text-white tabular-nums",
  characterStatBarTrack: "h-2 w-full overflow-hidden rounded-full bg-white/15",
  characterStatBarFill: "h-full rounded-full transition-all duration-200",
  characterGearSummaryBox:
    "border-t border-white/15 pt-4 text-xs leading-relaxed text-gray-200",
  characterGearSummaryLine: "text-gray-300",
  characterAiReviewButton:
    "flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white shadow-lg transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",

  // Правая колонка: стеклянная панель анкеты игрока
  rightFormColumn: "lg:col-span-7",
  questionnairePanel:
    "rounded-2xl border border-white/20 bg-[#0b1322]/45 p-6 backdrop-blur-xl shadow-[0_24px_64px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-white/10 sm:p-7",
  questionnaireHeaderRow: "mb-4 flex items-center justify-between gap-4",
  questionnaireTitle:
    "font-display text-xl font-semibold tracking-tight text-white",
  questionnaireResetIconButton:
    "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-gray-200 backdrop-blur-md transition-colors hover:border-white/40 hover:bg-white/15 hover:text-white",
  tabsBar: "flex flex-wrap gap-2 border-b border-white/15 pb-5",
  tabButtonBase:
    "inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold backdrop-blur-md transition-colors whitespace-nowrap shrink-0",
  tabButtonActive: "border-transparent text-white shadow-md",
  tabButtonInactive:
    "border-white/15 bg-white/10 text-gray-200 hover:bg-white/15 hover:text-white",

  // Поля формы и стеклянные карточки выбора
  tabContentStack: "mt-6 space-y-6",
  twoColGrid: "grid grid-cols-1 gap-4 sm:grid-cols-2",
  threeColGrid: "mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3",
  fourColGrid: "mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4",
  fieldLabel: "block text-xs font-semibold text-gray-200",
  textInput:
    "mt-2 w-full rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-sm text-white backdrop-blur-md placeholder:text-gray-300/70 focus:border-white/50 focus:bg-white/15 focus:outline-none",
  archetypeGrid: "mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2",
  archetypeOptionCard:
    "flex items-center gap-3.5 rounded-xl border p-3 text-left backdrop-blur-md transition-colors",
  archetypeOptionThumb: "h-14 w-12 shrink-0 rounded-lg object-cover object-top",
  archetypeOptionName: "truncate text-sm font-semibold text-white",
  archetypeOptionRole: "mt-0.5 truncate text-xs text-gray-300",
  optionButtonCompact:
    "min-h-[40px] rounded-xl border px-3 py-2 text-xs font-medium text-white backdrop-blur-md transition-colors",
  optionButtonWide:
    "min-h-[42px] rounded-xl border px-3 py-2 text-xs font-medium text-white backdrop-blur-md transition-colors",
  optionCardDetailed:
    "rounded-xl border p-3.5 text-left backdrop-blur-md transition-colors",
  optionCardTitle: "text-sm font-semibold text-white",
  optionCardHint: "mt-1 text-xs text-gray-300",
  accentSwatchesRow: "mt-2 flex flex-wrap gap-2.5",
  accentSwatchButton:
    "inline-flex min-h-[38px] items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition-colors",
  accentSwatchDot: "h-3 w-3 rounded-full",
  optionRowList: "mt-2 space-y-2",
  optionRowButton:
    "flex min-h-[40px] w-full items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-medium text-white backdrop-blur-md transition-colors",
  loadoutSynergyCard:
    "rounded-xl border border-white/20 bg-white/10 p-4 backdrop-blur-md",
  loadoutSynergyMeta: "text-xs text-gray-300",
  loadoutSynergyText: "mt-2 text-sm leading-relaxed text-gray-100",

  // Вкладка сохранённых чатов в кабинете
  chatsTabStack: "mt-6 space-y-4",
  chatsBannerCard:
    "flex flex-col gap-3 rounded-xl border border-white/20 bg-white/10 p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between",
  chatsBannerTitle: "text-sm font-semibold text-white",
  chatsBannerSubtitle: "mt-0.5 text-xs text-gray-300",
  chatsOpenWidgetButton:
    "inline-flex min-h-[38px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-md transition-opacity hover:opacity-90 whitespace-nowrap shrink-0",
  chatsEmptyBox:
    "rounded-xl border border-white/20 bg-white/10 p-8 text-center backdrop-blur-md",
  chatsListStack: "space-y-2.5",
  chatsListItemButton:
    "flex w-full items-center justify-between gap-4 rounded-xl border border-white/20 bg-white/10 p-4 text-left backdrop-blur-md transition-colors hover:border-white/40 hover:bg-white/15",
} as const;

export const chatClasses = {
  floatingLauncherAnchor:
    "fixed right-4 bottom-4 z-40 flex flex-col items-end gap-3 sm:right-7 sm:bottom-7",
  floatingDrawerWidth: "w-[calc(100vw-2rem)] sm:w-[420px]",
  floatingLauncherButton:
    "inline-flex min-h-[50px] items-center gap-2.5 rounded-full bg-[#195A42] px-5 py-3 text-sm font-semibold text-white shadow-xl transition-transform hover:scale-[1.03] hover:bg-[#217355] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#89D95B]",

  containerBase:
    "relative flex flex-col overflow-hidden border border-gray-200 bg-white text-gray-900 dark:border-[#2a3650] dark:bg-[#121a2e] dark:text-gray-100",
  containerWidgetSize:
    "h-[min(620px,calc(100vh-5rem))] w-full rounded-2xl shadow-2xl",
  containerEmbeddedSize: "h-full min-h-[540px] w-full rounded-2xl",

  headerBar:
    "flex items-center justify-between gap-3 border-b border-gray-200 bg-gray-50/90 px-4 py-3 dark:border-[#2a3650] dark:bg-[#1a2744]/90",
  headerTitle:
    "truncate font-display text-sm font-semibold tracking-tight text-gray-900 dark:text-white",
  headerSubtitle: "mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400",
  headerActionsGroup: "flex items-center gap-1.5 shrink-0",
  historyToggleButtonBase:
    "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#195A42]",
  historyToggleActive: "border-[#195A42] bg-[#195A42] text-white",
  historyToggleInactive:
    "border-gray-200 bg-white text-gray-700 hover:bg-gray-100 hover:text-gray-900 dark:border-[#2a3650] dark:bg-[#121a2e] dark:text-gray-200 dark:hover:bg-[#233254]",
  headerIconButton:
    "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#195A42] dark:border-[#2a3650] dark:bg-[#121a2e] dark:text-gray-300 dark:hover:bg-[#233254]",
  settingsIconButtonActive:
    "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#195A42] bg-[#195A42] text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#195A42]",

  // Панель истории чатов
  historyDrawerWrapper:
    "flex flex-1 flex-col overflow-hidden bg-gray-50 dark:bg-[#0e1526]",
  historyDrawerHeader:
    "flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-[#2a3650]",
  historyDrawerTitle:
    "font-display text-xs font-semibold text-gray-900 dark:text-white",
  historyDrawerSubtitle: "text-[11px] text-gray-500 dark:text-gray-400",
  historyNewChatButton:
    "inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[#195A42] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#144935]",
  historyThreadsList: "flex-1 space-y-2 overflow-y-auto p-3",
  historyThreadCardBase:
    "group flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 transition-colors",
  historyThreadCardActive:
    "border-[#195A42] bg-[#195A42]/10 dark:border-[#5ECFD2] dark:bg-[#2BB8BC]/15",
  historyThreadCardInactive:
    "border-gray-200 bg-white hover:border-gray-300 dark:border-[#2a3650] dark:bg-[#121a2e] dark:hover:border-[#3c4d70]",
  historyThreadTitle:
    "truncate text-sm font-medium text-gray-900 dark:text-white",
  historyThreadMeta:
    "mt-0.5 truncate text-[11px] text-gray-500 dark:text-gray-400 tabular-nums",
  historyDeleteButton:
    "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400",

  // Настройки уровня и темы внутри виджета
  settingsPanel:
    "space-y-3 border-b border-gray-200 bg-gray-50 px-4 py-3 text-xs dark:border-[#2a3650] dark:bg-[#0e1526]",
  settingsGroupLabel: "block font-semibold text-gray-700 dark:text-gray-300",
  settingsChipsRow: "mt-1.5 flex flex-wrap gap-1.5",
  settingsChipBase:
    "rounded-md border px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0",
  settingsLevelActive: "border-[#195A42] bg-[#195A42] text-white",
  settingsTopicActive:
    "border-[#195A42] bg-[#195A42]/10 text-[#195A42] dark:border-[#5ECFD2] dark:bg-[#2BB8BC]/15 dark:text-[#5ECFD2]",
  settingsChipInactive:
    "border-gray-200 bg-white text-gray-700 hover:border-[#195A42] dark:border-[#2a3650] dark:bg-[#121a2e] dark:text-gray-200",

  // Предупреждение о ключе и лента сообщений
  missingKeyBanner:
    "flex items-start gap-2.5 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200",
  messagesScrollArea: "flex-1 space-y-4 overflow-y-auto px-4 py-4",
  messageRowUser: "flex flex-col items-end",
  messageRowAssistant: "flex flex-col items-start",
  messageBubbleBase: "max-w-[90%] rounded-2xl px-3.5 py-2.5",
  messageBubbleUser: "bg-[#195A42] text-white",
  messageBubbleAssistant:
    "border border-gray-200 bg-[#F9FAFB] text-gray-800 dark:border-[#2a3650] dark:bg-[#1a2744] dark:text-gray-100",
  messageBubbleError:
    "border border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200",
  typingIndicatorRow:
    "flex items-center gap-2 py-0.5 text-sm text-gray-500 dark:text-gray-400",
  typingDotBase:
    "h-1.5 w-1.5 animate-bounce rounded-full bg-[#195A42] dark:bg-[#5ECFD2]",
  messageFooterMeta:
    "mt-1 flex items-center gap-2 px-1 text-[11px] text-gray-400 dark:text-gray-500 tabular-nums",
  messageCopyButton:
    "inline-flex items-center gap-1 text-gray-500 transition-colors hover:text-[#195A42] dark:text-gray-400 dark:hover:text-[#5ECFD2]",

  // Быстрые подсказки и форма отправки
  quickPromptsBar:
    "border-t border-gray-100 bg-gray-50/70 px-4 py-2 dark:border-[#2a3650]/70 dark:bg-[#101829]",
  quickPromptsList: "flex flex-wrap gap-1.5",
  quickPromptButton:
    "max-w-full truncate rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-left text-xs font-medium text-gray-700 transition-colors hover:border-[#195A42] hover:text-[#195A42] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#195A42] dark:border-[#2a3650] dark:bg-[#1a2744] dark:text-gray-200 dark:hover:border-[#5ECFD2] dark:hover:text-[#5ECFD2]",
  composerForm:
    "border-t border-gray-200 bg-white p-3 dark:border-[#2a3650] dark:bg-[#121a2e]",
  composerInputBox:
    "flex items-end gap-2 rounded-xl border border-gray-200 bg-[#F9FAFB] p-1.5 transition-colors focus-within:border-[#195A42] dark:border-[#2a3650] dark:bg-[#070b14] dark:focus-within:border-[#5ECFD2]",
  composerTextarea:
    "max-h-28 min-h-[36px] flex-1 resize-none bg-transparent px-2 py-1.5 text-[15px] text-gray-900 placeholder:text-gray-400 focus:outline-none dark:text-gray-100 dark:placeholder:text-gray-500",
  composerStopButton:
    "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-900 text-white transition-colors hover:bg-gray-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#195A42] dark:bg-gray-200 dark:text-gray-900 dark:hover:bg-white",
  composerSendButton:
    "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#195A42] text-white transition-colors hover:bg-[#144935] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#195A42]",
} as const;

export const modalClasses = {
  backdrop:
    "fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs",
  dialogCard:
    "w-full max-w-2xl rounded-2xl border border-gray-200 bg-white p-6 text-gray-900 shadow-2xl dark:border-[#2a3650] dark:bg-[#121a2e] dark:text-gray-100",
  dialogHeader: "flex items-center justify-between gap-4",
  dialogTitle:
    "font-display text-lg font-semibold text-gray-900 dark:text-white",
  dialogSubtitle: "mt-1 text-sm text-gray-600 dark:text-gray-300",
  dialogCloseButton:
    "inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 dark:border-[#2a3650] dark:text-gray-300 dark:hover:bg-[#1a2744]",
  tabsToolbar: "mt-5 flex items-center justify-between gap-3",
  tabsGroup: "inline-flex gap-1 rounded-lg bg-gray-100 p-1 dark:bg-[#070b14]",
  tabButtonActive:
    "rounded-md bg-white px-3 py-1.5 text-xs font-medium text-gray-900 shadow-sm transition-colors dark:bg-[#1a2744] dark:text-white",
  tabButtonInactive:
    "rounded-md px-3 py-1.5 text-xs font-medium text-gray-600 transition-colors dark:text-gray-400",
  copySnippetButton:
    "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#195A42] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#144935]",
  codeBlock:
    "mt-3 overflow-x-auto rounded-xl bg-[#070b14] p-4 font-mono-code text-xs leading-relaxed text-gray-100",
} as const;

export const markdownClasses = {
  container: "text-[15px] leading-relaxed",
  headingUser: "mt-3 mb-1 font-semibold text-white",
  headingAssistant:
    "mt-3 mb-1 font-semibold text-gray-900 dark:text-white",
  unorderedList: "my-2 list-disc space-y-1.5 pl-5",
  orderedList: "my-2 list-decimal space-y-1.5 pl-5",
  listItem: "leading-relaxed",
  paragraph: "my-1.5 leading-relaxed first:mt-0 last:mb-0",
  boldUser: "font-semibold text-white",
  boldAssistant: "font-semibold text-gray-900 dark:text-white",
  codeUser:
    "rounded bg-white/15 px-1.5 py-0.5 font-mono-code text-[0.85em]",
  codeAssistant:
    "rounded bg-gray-100 px-1.5 py-0.5 font-mono-code text-[0.85em] text-[#195A42] dark:bg-[#1a2744] dark:text-[#5ECFD2]",
} as const;

export const authClasses = {
  headerActionsRow: "flex items-center gap-2.5 shrink-0",
  headerAuthButton:
    "inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium text-white backdrop-blur-md transition-colors hover:border-white/40 hover:bg-white/15 whitespace-nowrap shrink-0",

  modalBackdrop:
    "fixed inset-0 z-50 flex items-center justify-center bg-[#070b14]/75 p-4 backdrop-blur-md",
  modalGlassCard:
    "w-full max-w-[460px] rounded-2xl border border-white/20 bg-[#0b1322]/75 p-6 text-white backdrop-blur-xl shadow-[0_24px_64px_rgba(0,0,0,0.65)] ring-1 ring-inset ring-white/10 sm:p-7",
  modalHeaderRow: "flex items-start justify-between gap-4",
  modalTitle: "font-display text-xl font-semibold tracking-tight text-white",
  modalSubtitle: "mt-1 text-sm leading-relaxed text-gray-300",
  modalCloseButton:
    "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-gray-300 transition-colors hover:border-white/40 hover:bg-white/15 hover:text-white",

  modeTabsBar:
    "mt-5 grid grid-cols-2 gap-1 rounded-xl border border-white/15 bg-white/5 p-1 backdrop-blur-md sm:grid-cols-4",
  modeTabActive:
    "rounded-lg bg-[#195A42] px-2.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors whitespace-nowrap",
  modeTabInactive:
    "rounded-lg px-2.5 py-2 text-xs font-medium text-gray-300 transition-colors hover:text-white whitespace-nowrap",

  formStack: "mt-5 space-y-4",
  fieldGroup: "space-y-1.5",
  fieldLabel: "block text-xs font-semibold text-gray-200",
  fieldLabelRow: "flex items-center justify-between gap-2",
  fieldTextInput:
    "w-full rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-sm text-white backdrop-blur-md placeholder:text-gray-400 focus:border-white/50 focus:bg-white/15 focus:outline-none",
  passwordFieldWrap: "relative",
  passwordFieldInput:
    "w-full rounded-xl border border-white/20 bg-white/10 py-2.5 pr-11 pl-3.5 text-sm text-white backdrop-blur-md placeholder:text-gray-400 focus:border-white/50 focus:bg-white/15 focus:outline-none",
  passwordToggleButton:
    "absolute top-1/2 right-2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-gray-300 transition-colors hover:bg-white/10 hover:text-white",
  fieldHintText: "text-xs text-gray-300",

  phoneChannelsGrid: "grid grid-cols-1 gap-2 sm:grid-cols-3",
  phoneChannelCardBase:
    "flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left backdrop-blur-md transition-colors",
  phoneChannelCardActive:
    "border-[#89D95B] bg-[#195A42]/35 text-white shadow-sm",
  phoneChannelCardInactive:
    "border-white/15 bg-white/5 text-gray-200 hover:border-white/35 hover:bg-white/10",
  phoneChannelTitleRow: "flex w-full items-center justify-between gap-1.5 text-xs font-semibold",
  phoneChannelCostHint: "text-[11px] text-gray-300",
  phoneChannelFreeTag: "text-[10px] font-semibold text-[#89D95B]",
  phoneChannelPaidTag: "text-[10px] font-medium text-amber-300",

  agreementsCard:
    "space-y-2.5 rounded-xl border border-white/15 bg-white/5 p-3.5 backdrop-blur-md",
  agreementRowLabel:
    "flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-gray-200",
  agreementCheckbox:
    "mt-0.5 h-4 w-4 shrink-0 rounded border-white/30 bg-white/10 accent-[#195A42]",

  telegramActionButton:
    "flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/20 px-4 py-2.5 text-sm font-semibold text-sky-100 backdrop-blur-md transition-colors hover:bg-sky-500/30",

  otpGrid: "grid grid-cols-6 gap-2 sm:gap-2.5",
  otpGrid4: "mx-auto grid max-w-[280px] grid-cols-4 gap-3",
  otpDigitInput:
    "h-12 w-full rounded-xl border border-white/25 bg-white/10 text-center font-mono-code text-lg font-semibold text-white backdrop-blur-md transition-colors focus:border-[#89D95B] focus:bg-white/15 focus:outline-none sm:h-13 sm:text-xl tabular-nums",
  otpResendRow:
    "flex flex-wrap items-center justify-between gap-2 text-xs text-gray-300",
  otpResendButton:
    "font-semibold text-[#89D95B] transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:text-gray-400 disabled:opacity-70",

  inlineLinkButton:
    "text-xs font-medium text-[#89D95B] transition-opacity hover:opacity-85",
  secondaryTextButton:
    "inline-flex items-center gap-1.5 text-xs font-medium text-gray-300 transition-colors hover:text-white",

  primarySubmitButton:
    "flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#195A42] px-5 py-3 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-[#217355] disabled:cursor-not-allowed disabled:opacity-50",

  alertErrorBox:
    "flex items-start gap-2.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2.5 text-xs leading-relaxed text-rose-100 backdrop-blur-md",
  alertSuccessBox:
    "flex items-start gap-2.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-100 backdrop-blur-md",
  alertInfoBox:
    "flex items-start gap-2.5 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3.5 py-2.5 text-xs leading-relaxed text-sky-100 backdrop-blur-md",

  // Вкладка аккаунта и безопасности внутри личного кабинета
  accountTabStack: "mt-6 space-y-5",
  accountGlassCard:
    "rounded-xl border border-white/20 bg-white/10 p-5 backdrop-blur-md",
  accountSummaryRow:
    "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
  accountEmailTitle: "text-sm font-semibold text-white",
  accountMetaText: "mt-1 text-xs text-gray-300",
  accountActionButtonsRow: "flex flex-wrap gap-2.5",
  accountSecondaryButton:
    "inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:border-white/40 hover:bg-white/15 whitespace-nowrap shrink-0",
  accountDangerButton:
    "inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-100 backdrop-blur-md transition-colors hover:bg-rose-500/25 whitespace-nowrap shrink-0",
  accountSecurityTitle: "text-sm font-semibold text-white",
  accountSecuritySubtitle: "mt-1 text-xs leading-relaxed text-gray-300",
  accountMethodSwitchRow: "mt-4 flex flex-wrap gap-2",
} as const;

