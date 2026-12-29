// Icons of the native tab bars: they take images, not React components, so the
// Lucide icons are exported as PNG (26 pt, stroke 2, 2.75 once selected). The bar
// tints them, and the logo of Home, in one colour.
export const tabIcons = {
  home: {
    default: require('@/assets/images/tab-home.png'),
    selected: require('@/assets/images/tab-home-selected.png'),
  },
  calendar: {
    default: require('@/assets/images/tab-calendar.png'),
    selected: require('@/assets/images/tab-calendar-selected.png'),
  },
  programs: {
    default: require('@/assets/images/tab-programs.png'),
    selected: require('@/assets/images/tab-programs-selected.png'),
  },
  library: {
    default: require('@/assets/images/tab-library.png'),
    selected: require('@/assets/images/tab-library-selected.png'),
  },
  progress: {
    default: require('@/assets/images/tab-progress.png'),
    selected: require('@/assets/images/tab-progress-selected.png'),
  },
  activity: {
    default: require('@/assets/images/tab-activity.png'),
    selected: require('@/assets/images/tab-activity-selected.png'),
  },
  clients: {
    default: require('@/assets/images/tab-clients.png'),
    selected: require('@/assets/images/tab-clients-selected.png'),
  },
};
