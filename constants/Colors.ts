export const LightColors = {
  // Core surface layers
  surface:                  '#F7F9FB',
  surfaceDim:               '#D8DADC',
  surfaceBright:            '#F7F9FB',
  surfaceContainerLowest:   '#FFFFFF',
  surfaceContainerLow:      '#F0F4F9',
  surfaceContainer:         '#EAE9F3',
  surfaceContainerHigh:     '#E4E9ED',
  surfaceContainerHighest:  '#DFE3E7',
  onSurface:                '#191C1E',
  onSurfaceVariant:         '#46464E',
  inverseSurface:           '#2D3133',
  inverseOnSurface:         '#EFF1F3',
  surfaceVariant:           '#E0E3E5',

  // Primary (deep navy/black-blue)
  primary:                  '#000000',
  onPrimary:                '#FFFFFF',
  primaryContainer:         '#0A086A',
  onPrimaryContainer:       '#7F81AA',
  inversePrimary:           '#C2C3EF',

  // Secondary (bright blue)
  secondary:                '#0060A9',
  onSecondary:              '#FFFFFF',
  secondaryContainer:       '#71B1FF',
  onSecondaryContainer:     '#004378',

  // Tertiary
  tertiary:                 '#000000',
  onTertiary:               '#FFFFFF',
  tertiaryContainer:        '#001C38',
  onTertiaryContainer:      '#2386E2',

  // Error
  error:                    '#BA1A1A',
  onError:                  '#FFFFFF',
  errorContainer:           '#FFDAD6',
  onErrorContainer:         '#93000A',

  // Outline
  outline:                  '#77767F',
  outlineVariant:           '#C7C5CF',
  surfaceTint:              '#595B82',

  // Background
  background:               '#F7F9FB',
  onBackground:             '#191C1E',

  // Status
  statusConnected:          '#22C55E',
  statusWeak:               '#F59E0B',
  statusSearching:          '#4AA1FE',
  statusOffline:            '#94A3B8',

  // Message bubbles
  messageSent:              '#0A086A',
  messageReceived:          '#E2E8F0',
  onMessageSent:            '#FFFFFF',
  onMessageReceived:        '#191C1E',
};

export const DarkColors: typeof LightColors = {
  surface:                  '#0F1117',
  surfaceDim:               '#0A0C11',
  surfaceBright:            '#1E2128',
  surfaceContainerLowest:   '#06080D',
  surfaceContainerLow:      '#141720',
  surfaceContainer:         '#1A1D26',
  surfaceContainerHigh:     '#22262E',
  surfaceContainerHighest:  '#2C3038',
  onSurface:                '#E6EBF0',
  onSurfaceVariant:         '#B0B8C4',
  inverseSurface:           '#E6EBF0',
  inverseOnSurface:         '#2C3135',
  surfaceVariant:           '#2E3140',

  primary:                  '#C2C3EF',
  onPrimary:                '#0F1065',
  primaryContainer:         '#1A1CB8',
  onPrimaryContainer:       '#C2C3EF',
  inversePrimary:           '#393C93',

  secondary:                '#A2C9FF',
  onSecondary:              '#001C38',
  secondaryContainer:       '#004881',
  onSecondaryContainer:     '#D3E4FF',

  tertiary:                 '#A2C9FF',
  onTertiary:               '#001C38',
  tertiaryContainer:        '#00315C',
  onTertiaryContainer:      '#D3E4FF',

  error:                    '#FFB4AB',
  onError:                  '#690005',
  errorContainer:           '#93000A',
  onErrorContainer:         '#FFDAD6',

  outline:                  '#4A4D5A',
  outlineVariant:           '#2E3140',
  surfaceTint:              '#C2C3EF',

  background:               '#0F1117',
  onBackground:             '#E6EBF0',

  statusConnected:          '#4ADE80',
  statusWeak:               '#FBB955',
  statusSearching:          '#60B4FF',
  statusOffline:            '#64748B',

  messageSent:              '#3D3FD9',
  messageReceived:          '#2A2D36',
  onMessageSent:            '#FFFFFF',
  onMessageReceived:        '#E6EBF0',
};

export const Spacing = {
  unit: 4,
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  gutter: 16,
};

export const Radius = {
  none: 0,
  sm: 2,
  default: 4,
  md: 6,
  lg: 8,
  xl: 12,
  xxl: 16,
  full: 9999,
};

export const FontFamily = {
  displayBold:      'System',
  headlineSemibold: 'System',
  body:             'System',
  bodySemibold:     'System',
  mono:             'monospace',
  monoSemibold:     'monospace',
};

export const FontSize = {
  displayLg:    32,
  headlineLg:   28,
  headlineMd:   24,
  headlineSm:   20,
  bodyLg:       16,
  bodyMd:       14,
  labelCaps:    12,
  statusLabel:  10,
};