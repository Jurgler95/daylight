// The tests assert German texts; without this, the device language would follow the machine's locale.
jest.mock('@/lib/i18n/language', () => ({ ...jest.requireActual('@/lib/i18n/language'), deviceLanguage: () => 'de' }));
// `Screen` scrolls in the keyboard aware view, whose native module is missing under Jest.
jest.mock('react-native-keyboard-controller', () => require('react-native-keyboard-controller/jest'));
// Work that runs in slices (links, outlook, summaries) can take longer than waitFor's one second
// when the machine is busy; the release action runs the whole suite, so give it room. The config
// module alone, since the package entry needs `expect`, which does not exist yet in setupFiles.
require('@testing-library/react-native/dist/config').configure({ asyncUtilTimeout: 5000 });
// Finished outlook backtests are kept in a file between starts; under Jest every run computes afresh.
require('@/lib/outlook/persist').setResultStorage(null);
