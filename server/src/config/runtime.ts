let shuttingDown = false;

/** Set when the graceful shutdown sequence begins. */
export const markShuttingDown = (): void => {
  shuttingDown = true;
};

/** Lets readiness fail fast while the server is draining connections. */
export const isShuttingDown = (): boolean => shuttingDown;
