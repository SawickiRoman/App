const mockInit = jest.fn();
const mockSetUser = jest.fn();
const mockCaptureException = jest.fn();
const mockSetContext = jest.fn();
const mockWithScope = jest.fn(
  (callback: (scope: { setContext: typeof mockSetContext }) => void) => {
    callback({ setContext: mockSetContext });
  },
);

function loadGlitchTip(dsn?: string) {
  jest.resetModules();
  jest.doMock('expo-constants', () => ({
    __esModule: true,
    default: {
      expoConfig: {
        extra: dsn ? { glitchTipDsn: dsn } : {},
      },
    },
  }));
  jest.doMock('@sentry/react-native', () => ({
    init: mockInit,
    setUser: mockSetUser,
    captureException: mockCaptureException,
    withScope: mockWithScope,
  }));

  return require('../glitchtip') as typeof import('../glitchtip');
}

describe('glitchtip', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('initializes the GlitchTip transport once with errors-only and privacy-safe settings', () => {
    const glitchTip = loadGlitchTip('https://public@example.glitchtip.test/1');

    glitchTip.initializeGlitchTip();
    glitchTip.initializeGlitchTip();

    expect(mockInit).toHaveBeenCalledTimes(1);
    expect(mockInit).toHaveBeenCalledWith({
      dsn: 'https://public@example.glitchtip.test/1',
      enableAutoSessionTracking: false,
      tracesSampleRate: 0,
      enableNativeFramesTracking: true,
      sendDefaultPii: false,
    });
    expect(glitchTip.isGlitchTipEnabled()).toBe(true);
  });

  it('stays disabled and treats reporting calls as no-ops when the DSN is absent', () => {
    const glitchTip = loadGlitchTip();

    glitchTip.initializeGlitchTip();
    glitchTip.captureAppException(new Error('not sent'), 'component stack');
    glitchTip.syncGlitchTipUser({ id: 'firebase-user-1' });

    expect(glitchTip.isGlitchTipEnabled()).toBe(false);
    expect(mockInit).not.toHaveBeenCalled();
    expect(mockWithScope).not.toHaveBeenCalled();
    expect(mockCaptureException).not.toHaveBeenCalled();
    expect(mockSetUser).not.toHaveBeenCalled();
  });

  it('captures an exception with React error-boundary context after initialization', () => {
    const glitchTip = loadGlitchTip('https://public@example.glitchtip.test/1');
    const error = new Error('render failed');

    glitchTip.initializeGlitchTip();
    glitchTip.captureAppException(error, 'in BrokenScreen');

    expect(mockSetContext).toHaveBeenCalledWith('react_error_boundary', {
      componentStack: 'in BrokenScreen',
    });
    expect(mockCaptureException).toHaveBeenCalledWith(error);
  });

  it('synchronizes only Firebase UID and clears user context on sign-out', () => {
    const glitchTip = loadGlitchTip('https://public@example.glitchtip.test/1');

    glitchTip.initializeGlitchTip();
    glitchTip.syncGlitchTipUser({ id: 'firebase-user-1' });
    glitchTip.syncGlitchTipUser(null);

    expect(mockSetUser).toHaveBeenNthCalledWith(1, { id: 'firebase-user-1' });
    expect(mockSetUser).toHaveBeenNthCalledWith(2, null);
  });
});
