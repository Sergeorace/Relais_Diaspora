import { expect, test, type Page } from '@playwright/test';

async function loginWithCredentials(page: Page, email: string, password: string) {
  await page.goto('/login');
  await expect(page.getByLabel(/^E-mail$/i)).toBeVisible({ timeout: 15_000 });
  await page.getByLabel(/^E-mail$/i).fill(email);
  await page.getByLabel(/^Mot de passe$/i).fill(password);
  await page.getByRole('button', { name: /^Se connecter$/i }).click();
}

test.describe('Relais Diaspora — Vérification complète inter-pages', () => {
  test('parcours Client : inscription, notifications, demande, offres, mission, appel, chat, paiements, profil', async ({
    page,
  }) => {
    // 1. Landing -> Inscription -> OTP -> Dashboard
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

    // 2. Cloche de notifications interactive + persistance après actualisation F5
    await page.getByRole('button', { name: /Notifications/i }).click();
    await expect(page.getByRole('button', { name: /Tester une notification/i })).toBeVisible();
    await page.getByRole('button', { name: /Tester une notification/i }).click();
    await expect(page.getByText(/Alerte diaspo/i).first()).toBeVisible();
    await page.getByRole('button', { name: /Tout marquer lu/i }).click();
    await expect(page.getByRole('button', { name: /Tout marquer lu/i })).toHaveCount(0);

    await page.reload();
    await expect(page).toHaveURL(/\/dashboard/);
    const bellBtn = page.getByRole('button', { name: /Notifications/i });
    await expect(bellBtn).toBeVisible();
    await bellBtn.click();
    await expect(page.getByRole('button', { name: /Tout marquer lu/i })).toHaveCount(0);
    await page.keyboard.press('Escape');

    // 2b. Menu Notifications (/notifications) : accessible dans la barre latérale + filtres
    await page.locator('a[href="/notifications"]').first().click();
    await expect(page).toHaveURL(/\/notifications/);
    await expect(page.getByRole('heading', { name: /^Notifications$/i })).toBeVisible();
    await page.getByRole('button', { name: /Tester une notification/i }).click();
    await expect(page.getByText(/Alerte diaspo/i).first()).toBeVisible();
    await page.getByRole('button', { name: /Non lues/i }).click();
    await page.getByRole('button', { name: /Tout marquer lu/i }).click();
    await expect(page.getByText(/aucune notification non lue/i)).toBeVisible();

    // 3. Retour Tableau de bord -> Création de demande Maison (carte zone floue) -> Détail demande
    await page.locator('a[href="/dashboard"]').first().click();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.locator('a[href="/requests/new"]').first().click();
    await page.getByRole('button', { name: /^Maison$/i }).click();
    await expect(page.getByText(/L’adresse complète n’est visible que/i)).toBeVisible();
    await page.getByLabel(/Titre de l’annonce/i).fill('Visite maison Bè E2E');
    await page.locator('textarea').fill('Vérification mensuelle portail et compteur CEET.');
    await page.getByRole('button', { name: /Publier l’annonce/i }).click();
    await expect(page).toHaveURL(/\/requests\/\d+/);

    // 4. Comparaison d'offres -> Acceptation -> Suivi mission
    await page.locator('a[href="/offers"]').first().click();
    await expect(page.getByText('Intervenant K.')).toBeVisible();
    await page.getByRole('button', { name: /Choisir cette offre/i }).first().click();
    await expect(page).toHaveURL(/\/missions\/\d+/);
    await expect(page.getByText(/Code de remise/i)).toBeVisible();

    // 5. Appel audio & vidéo LiveKit -> Muet -> Raccrocher -> Retour mission
    await page.locator('a[href*="kind=video"]').first().click();
    await expect(page).toHaveURL(/\/call\/\d+\?kind=video/);
    await expect(page.getByText(/Appel dans l’application/i)).toBeVisible();
    await page.getByRole('button', { name: /Muet/i }).click();
    await expect(page.getByText(/Micro coupé/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Caméra/i })).toBeVisible();
    await page.getByRole('button', { name: /Raccrocher/i }).click();
    await expect(page).toHaveURL(/\/missions\/\d+/);

    // 6. Messagerie temps réel : message normal -> réponse automatique + message bloqué
    await page.locator('a[href^="/messages/"]').first().click();
    await expect(page).toHaveURL(/\/messages\/\d+/);
    await page.getByPlaceholder(/Écrire un message/i).fill('Merci, tenez-moi informé dès le départ.');
    await page.getByRole('button', { name: /Envoyer/i }).click();
    await expect(page.getByText(/Merci, tenez-moi informé dès le départ/i)).toBeVisible();
    await expect(page.getByText(/Bien reçu sur #/i).first()).toBeVisible({ timeout: 5000 });
    await page.getByPlaceholder(/Écrire un message/i).fill('Mon WhatsApp est +228 90 12 34 56');
    await page.getByRole('button', { name: /Envoyer/i }).click();
    await expect(page.getByText(/Contact masqué/i).first()).toBeVisible();

    // 7. Paiements séquestre + reçus PDF / Excel (sans export JSON)
    await page.locator('a[href="/payments"]').first().click();
    await expect(page.getByText(/Paiement sécurisé/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /^JSON$/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^PDF$/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /^Excel$/i }).first()).toBeVisible();

    // 8. Profil (identité + confidentialité) & Paramètres (langue, devise) + Déconnexion
    await page.locator('a[href="/profile"]').first().click();
    await expect(page).toHaveURL(/\/profile/);
    await expect(page.getByRole('heading', { name: /^Mon profil$/i })).toBeVisible();
    await expect(
      page.getByText(/Confidentialité et données personnelles/i)
    ).toBeVisible();

    await page.locator('a[href="/settings"]').first().click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(page.getByRole('heading', { name: /^Paramètres$/i })).toBeVisible();
    await page.getByRole('button', { name: /^EUR$/i }).click();
    await page.getByRole('button', { name: /English/i }).first().click();
    await expect(page.getByRole('heading', { name: /^Settings$/i })).toBeVisible();

    await page.getByRole('button', { name: /Log out|Déconnexion/i }).first().click();
    await expect(page).toHaveURL(/\/login/);
  });

  test('parcours Intervenant : missions disponibles, soumission offre, Mes offres, suivi & gains', async ({
    page,
  }) => {
    await loginWithCredentials(page, 'koffi.lome@example.test', 'Relais@2026!');
    await expect(page).toHaveURL(/\/dashboard/);

    // 1. Missions disponibles -> Faire une offre
    await page.locator('a[href="/provider/missions"]').first().click();
    await expect(page).toHaveURL(/\/provider\/missions/);
    await page.getByRole('button', { name: /Faire une offre/i }).first().click();
    await page.locator('textarea').fill('Disponible cet après-midi avec reçu photo.');
    await page.getByRole('button', { name: /Envoyer mon offre/i }).click();

    // 2. Mes offres -> filtres
    await page.locator('a[href="/provider/offers"]').first().click();
    await expect(page).toHaveURL(/\/provider\/offers/);
    await expect(page.getByRole('button', { name: /Toutes/i })).toBeVisible();
    await page.getByRole('button', { name: /En attente/i }).click();

    // 3. Mission en cours #1042 -> Déclarer étape & valider livraison avec code 482917
    await page.locator('a[href="/missions"]').first().click();
    await page.locator('a[href="/missions/1042"]').first().click();
    await page.getByRole('button', { name: /Je suis en route/i }).click();
    await page.getByLabel(/Code de remise donné par le client/i).fill('482917');
    await page.getByRole('button', { name: /Valider la livraison/i }).click();
    await expect(page.getByText(/Livraison validée par code à usage unique/i)).toBeVisible();

    // 4. Gains intervenant mis à jour
    await page.locator('a[href="/payments"]').first().click();
    await expect(page.getByRole('heading', { name: /Mes gains/i })).toBeVisible();
  });

  test('parcours Modération & Admin : alertes -> restriction utilisateur, litige -> journal, paramètres', async ({
    page,
  }) => {
    await loginWithCredentials(page, 'admin@relais-diaspora.test', 'Admin@2026!');
    await expect(page).toHaveURL(/\/admin/);

    // 1. Vue d'ensemble : valider un intervenant en attente (Ama R.)
    await expect(page.getByText('Ama R.')).toBeVisible();
    await page.getByRole('button', { name: /^Valider$/i }).first().click();

    // 2. Modération alertes -> Restaurer alerte -> Persistance après F5 -> Lever restriction
    await page.locator('a[href="/moderation"]').first().click();
    await expect(page.getByText('Yao B.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Restaurer$/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /^Restaurer$/i }).first().click();
    await expect(page.getByText(/Alerte restaurée/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Restaurer$/i })).toHaveCount(0);
    await page.reload();
    await expect(page).toHaveURL(/\/moderation/);
    await expect(page.getByRole('button', { name: /^Restaurer$/i })).toHaveCount(0);
    await page.locator('a[href="/admin/users"]').first().click();
    await expect(page.getByText('Yao B.')).toBeVisible();
    await page.getByRole('button', { name: /Lever la restriction/i }).first().click();
    await expect(page.getByRole('button', { name: /Lever la restriction/i })).toHaveCount(0);

    // 3. Litige #1031 -> Modifier/Supprimer photo preuve -> Note + Confirmation -> Journal
    await page.locator('a[href="/moderation/disputes"]').first().click();
    await expect(page.getByText('#1031')).toBeVisible();
    await expect(page.getByText(/^Modifier$/i).first()).toBeVisible();
    await page.getByRole('button', { name: /Supprimer 1/i }).first().click();
    await expect(page.getByRole('button', { name: /Supprimer 1/i })).toHaveCount(0);
    await page.getByLabel(/Note de décision/i).first().fill('Preuves insuffisantes, remboursement validé.');
    await page.getByRole('button', { name: /Rembourser le client/i }).first().click();
    const confirmDialog = page.getByRole('dialog');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: /Rembourser le client/i }).click();
    await expect(page.getByText(/Dossier clôturé/i).first()).toBeVisible();

    await page.locator('a[href="/admin/ledger"]').first().click();
    await expect(page.getByText(/dispute\.refund_to_client/i)).toBeVisible();

    // 4. Paramètres plateforme & Notifications dans le menu Admin
    await page.locator('a[href="/notifications"]').first().click();
    await expect(page).toHaveURL(/\/notifications/);
    await expect(page.getByRole('heading', { name: /^Notifications$/i })).toBeVisible();

    await page.locator('a[href="/admin/settings"]').first().click();
    await page.getByRole('button', { name: /Enregistrer/i }).click();
  });

  test('connexion Admin sans Service Worker (repli MSW en mémoire)', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL, serviceWorkers: 'block' });
    const page = await context.newPage();
    await loginWithCredentials(page, 'admin@relais-diaspora.test', 'Admin@2026!');
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByRole('heading', { name: /Vue d’ensemble/i })).toBeVisible();
    await context.close();
  });
});
