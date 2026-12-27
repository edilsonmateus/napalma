export function demoEventsEnabled() {
  return process.env.DEMO_EVENTS_ENABLED !== "false";
}

export function publicEventDemoFilter() {
  return demoEventsEnabled() ? {} : { isDemo: false };
}

export function isEventDemoVisible(event) {
  return !event.isDemo || demoEventsEnabled();
}
