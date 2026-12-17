import App from './App';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';

export default function AdminApp() {
  return <ToastProvider><AuthProvider><App /></AuthProvider></ToastProvider>;
}
