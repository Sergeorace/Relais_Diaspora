import { expect, test } from '@playwright/test';

test.describe('Relais Diaspora E2E flows', () => {
  test('inscription, création de demande, acceptation offre, suivi, paiement et chat', async ({
    page,
  }) => {
    // 1. Landing & Registration (Client 2 steps: form -> OTP 123456)
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Votre pays, à portée de main/i })).toBeVisible({
      timeout: 15_000,
    });

    await page.locator('a[href="/register"]').first().click();
    await page.getByLabel(/Nom affiché/i).fill('Kossi T.');
    await page.getByLabel(/E-mail/i).fill('kossi.e2e@example.org');
    await page.getByLabel(/Mot de passe/i).fill('password123');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /Continuer/i }).click();

    await expect(page.getByText(/Vérification OTP/i)).toBeVisible();
    await page.getByRole('button', { name: /Valider le code/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // 2. Create Request
    await page.locator('a[href="/requests/new"]').first().click();
    await page.getByLabel(/Titre de l’annonce/i).fill('Course Pharmacie Tokoin E2E');
    await page.locator('textarea').fill('Ordonnance familiale urgente sans contact direct.');
    await page.getByRole('button', { name: /Publier ma demande/i }).click();
    await expect(page).toHaveURL(/\/requests\/\d+/);

    // 3. Compare offers & accept one -> navigates to Mission tracking
    await page.locator('a[href="/offers"]').first().click();
    await expect(page.getByText('Intervenant K.')).toBeVisible();
    await page.getByRole('button', { name: /Choisir cette offre/i }).first().click();
    await expect(page).toHaveURL(/\/missions\/\d+/);
    await expect(page.getByText(/Code de remise/i)).toBeVisible();

    // 4. Mission chat + anti-contact warning
    await page.locator('a[href^="/messages/"]').first().click();
    await expect(page).toHaveURL(/\/messages\/\d+/);
    await page.getByPlaceholder(/Écrire un message/i).fill('Mon WhatsApp est +228 90 12 34 56');
    await page.getByRole('button', { name: /Envoyer/i }).click();
    await expect(page.getByText(/Contact masqué/i).first()).toBeVisible();

    // 5. Payments escrow screen
    await page.locator('a[href="/payments"]').first().click();
    await expect(page.getByText(/Paiement sécurisé/i)).toBeVisible();
    await expect(page.getByText(/1 EUR = 655,96 FCFA/i).first()).toBeVisible();
  });
});
