OpenTrack Manager Enhancement Roadmap

Implement the following features in priority order:

P1:

1. Browser Autofill Extension (Chrome, Firefox, Edge, Safari)
2. Link TOTP directly to vault items
3. Passkey/WebAuthn/FIDO2 support
4. Import from Bitwarden, 1Password, LastPass, Chrome and Firefox exports
5. Vault item password history and restore

P2:
6. End-to-end encrypted notes using existing per-user Fernet key
7. Tags and full-text search for notes
8. Note version history and restore
9. Note expiration / auto-delete schedules
10. Custom fields for vault items

P3:
11. SSH key vault type
12. Encrypted file attachments for vault items and notes
13. Automatic service icons and favicons
14. Recovery code manager linked to vault items
15. Secure share links with max views, open notifications, Telegram alerts, audit logging and self-destruct support

P4:
16. Password health dashboard
17. Offline encrypted vault mode
18. Secure note sharing
19. Markdown editor for notes
20. Linked notes / personal knowledge base system

Requirements:

* Maintain existing FastAPI architecture.
* Use PostgreSQL-compatible schema migrations.
* Preserve backward compatibility.
* Encrypt all sensitive data before database storage.
* Add audit log entries for all security-sensitive actions.
* Extend Telegram notifications where applicable.
* Keep mobile-first responsive UI.
* Use TypeScript types for all frontend changes.
* Follow existing OpenTrack Manager design system.
