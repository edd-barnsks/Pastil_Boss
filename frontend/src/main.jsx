import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <React.Suspense fallback={<div role="status" className="min-h-screen grid place-items-center text-stone-600">Loading workspace…</div>}>
            <App />
        </React.Suspense>
    </React.StrictMode>
);
