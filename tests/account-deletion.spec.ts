import { expect, test } from '@playwright/test';

test.describe('Public /account-deletion page', () => {
  test('renders deletion instructions, disclosures, and completes external OTP deletion flow on desktop and mobile', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.route('**/account-deletion/request', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          request_ref: 'DEL-20261214-WEBTEST1',
          status: 'PENDING_VERIFICATION',
          channel: 'EMAIL_OTP',
          expires_in_seconds: 600,
          message:
            'If an active Restamp account is associated with that email address, a 6-digit verification code has been sent.',
        }),
      });
    });

    await page.route('**/account-deletion/confirm', async (route) => {
      const payload = route.request().postDataJSON() as { code?: string };
      if (payload?.code !== '482913') {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Invalid or expired verification code.' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          request_ref: 'DEL-20261214-WEBTEST1',
          status: 'COMPLETED',
          completed_at: '2026-12-14T13:55:00Z',
          message:
            'Your Restamp account has been permanently deleted and your personal details have been erased or anonymized.',
        }),
      });
    });

    await page.route('**/account-deletion/status/DEL-20261214-WEBTEST1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          request_ref: 'DEL-20261214-WEBTEST1',
          status: 'COMPLETED',
          source: 'WEBSITE',
          created_at: '2026-12-14T13:54:00Z',
          completed_at: '2026-12-14T13:55:00Z',
        }),
      });
    });

    await page.goto('/account-deletion');
    // Must stay on /account-deletion (not redirect to /privacy-policy)
    await expect(page).toHaveURL(/\/account-deletion$/);
    await expect(page.getByRole('heading', { name: 'Restamp Account Deletion' })).toBeVisible();
    await expect(page.getByText('com.restamp.app')).toBeVisible();
    await expect(page.getByText(/Indian tax, GST, and accounting laws/i)).toBeVisible();

    // Check mobile responsiveness without horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(hasOverflow).toBe(false);
    await page.setViewportSize({ width: 1280, height: 800 });

    // Invalid email shows validation error
    await page.fill('#deletion-email', 'not-an-email');
    await page.getByTestId('deletion-request-btn').click();
    await expect(page.getByTestId('deletion-error')).toBeVisible();

    // Valid email advances to OTP verification step
    await page.fill('#deletion-email', 'user@example.com');
    await page.getByTestId('deletion-request-btn').click();
    await expect(page.locator('#deletion-otp')).toBeVisible();
    await expect(page.getByText('DEL-20261214-WEBTEST1')).toBeVisible();

    // Wrong OTP displays backend error cleanly
    await page.fill('#deletion-otp', '000000');
    await page.fill('#deletion-confirm-word', 'DELETE');
    await page.getByTestId('deletion-confirm-btn').click();
    await expect(page.getByTestId('deletion-error')).toContainText('Invalid or expired');

    // Correct OTP completes deletion
    await page.fill('#deletion-otp', '482913');
    await page.getByTestId('deletion-confirm-btn').click();
    await expect(page.getByTestId('deletion-completed-panel')).toBeVisible();
    await expect(page.getByTestId('deletion-completed-panel')).toContainText('DEL-20261214-WEBTEST1');
    await expect(page.getByTestId('deletion-completed-panel')).toContainText('COMPLETED');

    // Privacy-safe status lookup works without exposing email/PII
    await page.getByRole('button', { name: 'Check Status' }).click();
    await expect(page.getByText('WEBSITE', { exact: true })).toBeVisible();
  });

  test('allows unpaid and incomplete-onboarding users on /profile to verify email and delete account without redirects', async ({ page }) => {
    let emailVerified = false;
    let currentEmail = 'unverified.user@example.com';

    await page.route('**/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 505,
          display_name: 'Unpaid Owner',
          phone: '+919876543210',
          email: currentEmail,
          email_verified: emailVerified,
          role: null,
          providers: ['phone'],
          is_admin: false,
          profile_completed: false,
          available_roles: [],
          pending_role: 'OWNER',
          capabilities: { owner: false, dealer: false, buyer: false, switchable_roles: [] },
          owner_payment_prompt_seen_at: null,
          dealer_payment_prompt_seen_at: null,
        }),
      });
    });

    await page.route('**/users/me/email/change/request', async (route) => {
      const body = route.request().postDataJSON() as { new_email: string };
      currentEmail = body.new_email;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          message: "We've sent a verification code to your new email address.",
          new_email: currentEmail,
          expires_in_seconds: 600,
          resend_cooldown_seconds: 60,
        }),
      });
    });

    await page.route('**/users/me/email/change/verify', async (route) => {
      emailVerified = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'Your email address has been updated successfully.',
          email: currentEmail,
          verified: true,
          verified_at: '2026-12-14T16:45:00Z',
          delivery_available: true,
          preferences: { enquiries: true, visits: true, listings: true },
        }),
      });
    });

    await page.route('**/auth/delete-account/request', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          request_ref: 'DEL-20261214-UNPAID01',
          status: 'PENDING_VERIFICATION',
          channel: 'EMAIL_OTP',
          masked_destination: 'un***@example.com',
          expires_in_seconds: 600,
          message: 'Verification code sent.',
        }),
      });
    });

    await page.route('**/auth/delete-account/confirm', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          request_ref: 'DEL-20261214-UNPAID01',
          status: 'COMPLETED',
          completed_at: '2026-12-14T16:46:00Z',
          message: 'Account deleted.',
        }),
      });
    });

    await page.addInitScript(() => {
      window.sessionStorage.setItem(
        'restamp_session',
        JSON.stringify({
          token: 'test-token',
          refreshToken: 'test-refresh',
          userId: 505,
          role: null,
          displayName: 'Unpaid Owner',
          email: 'unverified.user@example.com',
          emailVerified: false,
          phone: '+919876543210',
          profileCompleted: false,
          availableRoles: [],
          isAdmin: false,
          expiresAt: Date.now() + 3600_000,
        }),
      );
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByTestId('profile-email-unverified-badge')).toBeVisible();
    await expect(page.getByTestId('delete-account-btn')).toBeVisible();

    // Unverified email blocks deletion OTP inside dialog and links directly to verification
    await page.getByTestId('delete-account-btn').click();
    await expect(page.getByTestId('delete-dialog-verify-email-notice')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send OTP' })).toBeDisabled();
    await page.getByTestId('delete-dialog-verify-email-btn').click();

    // Verify email inline on /profile
    await page.getByTestId('profile-email-send-code-btn').click();
    await page.fill('#profile-verify-email-code', '123456');
    await page.getByTestId('profile-email-confirm-code-btn').click();
    await expect(page.getByTestId('profile-email-verified-badge')).toBeVisible();

    // Now deletion OTP & DELETE flow succeeds without redirecting unpaid user
    await page.getByTestId('delete-account-btn').click();
    await expect(page.getByRole('button', { name: 'Send OTP' })).toBeEnabled();
    await page.getByRole('button', { name: 'Send OTP' }).click();
    await page.fill('#profile-delete-otp', '654321');
    await page.fill('#profile-delete-word', 'DELETE');
    await page.getByRole('button', { name: 'Delete Forever' }).click();
    await expect(page.getByText('DEL-20261214-UNPAID01')).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
