/**
 * API Key Setup Component
 * Modal for configuring FRUX API key on first launch
 */

import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

const API_KEY_STORAGE_KEY = 'frux_api_key';

// Get stored API key
export function getStoredApiKey(): string | null {
  return localStorage.getItem(API_KEY_STORAGE_KEY);
}

// Save API key
export function saveApiKey(key: string): void {
  localStorage.setItem(API_KEY_STORAGE_KEY, key);
}

// Clear API key
export function clearApiKey(): void {
  localStorage.removeItem(API_KEY_STORAGE_KEY);
}

// Check if API key is configured
export function isApiKeyConfigured(): boolean {
  const key = getStoredApiKey();
  return !!key && key.length > 0;
}

interface ApiKeySetupProps {
  onApiKeySet: (key: string) => void;
  isOpen: boolean;
  onClose?: () => void;
  isRequired?: boolean; // If true, user can't close without setting key
}

export function ApiKeySetup({ onApiKeySet, isOpen, onClose, isRequired = true }: ApiKeySetupProps) {
  const { t } = useTranslation();
  const [apiKey, setApiKey] = useState('');
  const [error, setError] = useState('');
  const [isValidating, setIsValidating] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      setError(t('apiKey.errorEmpty'));
      return;
    }

    // Basic validation: FRUX keys start with specific prefixes
    if (!trimmedKey.startsWith('th_') && !trimmedKey.startsWith('sk_')) {
      setError(t('apiKey.errorInvalid'));
      return;
    }

    setIsValidating(true);
    setError('');

    try {
      // Test the API key with a health check
      const isValid = await window.surBrowser.setApiKey(trimmedKey);

      if (isValid) {
        saveApiKey(trimmedKey);
        onApiKeySet(trimmedKey);
      } else {
        setError(t('apiKey.errorUnauthorized'));
      }
    } catch (err) {
      setError(t('apiKey.errorConnection'));
    } finally {
      setIsValidating(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="api-key-modal-backdrop">
      <div className="api-key-modal">
        <div className="api-key-modal-header">
          <div className="api-key-icon">
            <KeyIcon />
          </div>
          <h2>{t('apiKey.title')}</h2>
          <p>{t('apiKey.description')}</p>
        </div>

        <form onSubmit={handleSubmit} className="api-key-form">
          <div className="api-key-input-group">
            <label htmlFor="apiKey">{t('apiKey.label')}</label>
            <input
              id="apiKey"
              type="password"
              value={apiKey}
              onChange={(e) => {
                setApiKey(e.target.value);
                setError('');
              }}
              placeholder={t('apiKey.placeholder')}
              className={error ? 'error' : ''}
              autoFocus
            />
            {error && <span className="api-key-error">{error}</span>}
          </div>

          <div className="api-key-help">
            <span>{t('apiKey.helpText')}</span>
            <a
              href="https://frux.pro/dashboard"
              target="_blank"
              rel="noopener noreferrer"
              className="api-key-link"
            >
              {t('apiKey.getKey')} <ExternalLinkIcon />
            </a>
          </div>

          <div className="api-key-actions">
            {!isRequired && onClose && (
              <button type="button" className="api-key-btn secondary" onClick={onClose}>
                {t('apiKey.cancel')}
              </button>
            )}
            <button
              type="submit"
              className="api-key-btn primary"
              disabled={isValidating || !apiKey.trim()}
            >
              {isValidating ? t('apiKey.validating') : t('apiKey.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// Key icon
function KeyIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
    </svg>
  );
}

// External link icon
function ExternalLinkIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

export default ApiKeySetup;
