import { Keyboard } from 'react-native';

export default function dismissKeyboardIfOpen() {
  if (!Keyboard.isVisible()) return false;
  Keyboard.dismiss();
  return true;
}
