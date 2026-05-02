const { AppRegistry } = require('react-native');
const {
  RNAndroidNotificationListenerHeadlessJsName,
} = require('react-native-notification-listener');
const { saveNotificationFromHeadlessPayload } = require('./lib/notifications-store');

AppRegistry.registerHeadlessTask(RNAndroidNotificationListenerHeadlessJsName, () => {
  return async ({ notification } = {}) => {
    try {
      await saveNotificationFromHeadlessPayload(notification);
    } catch {
      // Never throw from headless task.
    }
  };
});

require('expo-router/entry');
