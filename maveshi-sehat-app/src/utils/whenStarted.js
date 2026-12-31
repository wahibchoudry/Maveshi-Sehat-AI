/** Runs the action once the start page has made room for the first page. Navigating earlier would be undone by it. */
export const whenStarted = (navigationRef, action) => {
  const hasStarted = () => {
    if (!navigationRef.isReady()) return false;
    const route = navigationRef.getCurrentRoute();
    return !!route && route.name !== 'Splash';
  };
  if (hasStarted()) {
    action();
    return;
  }
  const stop = navigationRef.addListener('state', () => {
    if (!hasStarted()) return;
    stop();
    action();
  });
};
