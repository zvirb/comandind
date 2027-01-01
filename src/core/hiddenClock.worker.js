/** A clock for a page that is not drawn: timers of a worker go on at full speed in a hidden tab (E13). */
const TICKS_PER_SECOND = 15; // DEFAULT_SIM_TICK_HZ

setInterval(() => self.postMessage(null), 1000 / TICKS_PER_SECOND);
