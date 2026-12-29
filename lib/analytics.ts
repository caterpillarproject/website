// Visit counts with PostHog (project "caterpillarproject.org", US cloud), privacy first: no cookies or
// stored IDs, no person profiles, no session replay, and the text of the pages is never sent.
// Events go through this site's /relay rewrite. The project token is public by design.
const TOKEN = 'phc_wZaRAbj4PmkzoR5weCkPHwnemTXg8pxGmoB8TDxg9yKr';

async function start() {
  // previews and local development send nothing
  if (location.hostname !== 'caterpillarproject.org') return null;
  const { default: posthog } = await import('posthog-js');
  posthog.init(TOKEN, {
    api_host: '/relay',
    ui_host: 'https://us.posthog.com',
    defaults: '2026-08-30',
    cookieless_mode: 'always',
    person_profiles: 'never',
    mask_all_text: true,
    disable_session_recording: true,
    disable_surveys: true,
    advanced_disable_feature_flags: true,
    capture_exceptions: false,
  });
  return posthog;
}

let ready: ReturnType<typeof start> | undefined;

export function startAnalytics() {
  return (ready ??= start().catch(() => null));
}

/** Never pass anything a visitor has typed. */
export function track(event: string, properties?: Record<string, string>) {
  void startAnalytics().then((posthog) => posthog?.capture(event, properties));
}
