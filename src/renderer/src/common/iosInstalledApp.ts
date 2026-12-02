// Make OpenCOR's Web app fill the screen when it is installed on iOS.
// Note #1: when installed on iOS, OpenCOR's Web app goes under the status bar (see index.html), but iOS may lay it out
//          as if it didn't, i.e. as if the screen was shorter by the height of the status bar, leaving an empty band at
//          the bottom of the screen. This affects 100dvh (after a change of orientation), as well as position: fixed
//          (always, and iOS then doesn't even draw what is past that shorter screen). So, we measure the height of #app
//          and, if it is shorter than the screen by no more than the height of a status bar, we give it the height of
//          the screen.
// Note #2: navigator.standalone is only defined by iOS, and it is only true when OpenCOR's Web app runs as an installed
//          app, so we leave everything else alone (including an iPad window that is legitimately shorter than the
//          screen, since its gap would be bigger than that of a status bar).
// Note #3: we also tag our document with the "opencor-ios-installed-app" class, so that our CSS can keep our contents
//          out of the band that iOS blurs below the status bar (see index.html and src/components/MainMenu.vue). We
//          can't rely on @media (display-mode: standalone) for this since it also matches an installed copy of
//          OpenCOR's Web app on other platforms (e.g., using Chrome on Windows) and a host application that is itself
//          installed.

const MAX_STATUS_BAR_HEIGHT = 100;

export const fitIosInstalledAppToScreen = (): void => {
  if ((navigator as Navigator & { standalone?: boolean }).standalone !== true) {
    return;
  }

  document.documentElement.classList.add('opencor-ios-installed-app');

  const app = document.getElementById('app');

  if (!app) {
    return;
  }

  const update = (): void => {
    // Measure the height of #app as laid out by iOS.

    app.style.removeProperty('height');

    // Note: screen.width and screen.height don't change with the orientation on iOS.

    const screenHeight = window.matchMedia('(orientation: landscape)').matches
      ? Math.min(screen.width, screen.height)
      : Math.max(screen.width, screen.height);
    const gap = screenHeight - app.getBoundingClientRect().height;

    if (gap > 0 && gap <= MAX_STATUS_BAR_HEIGHT) {
      app.style.height = `${screenHeight}px`;
    }
  };

  update();

  // Update #app whenever the size of our window changes (e.g., after a change of orientation), once iOS has laid it
  // out.

  window.addEventListener('resize', () => {
    requestAnimationFrame(update);
  });
};
