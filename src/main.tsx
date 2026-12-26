import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { UdamoErrorBoundary } from './components/UdamoErrorBoundary';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <UdamoErrorBoundary>
    <App />
  </UdamoErrorBoundary>
);
