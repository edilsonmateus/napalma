import { Router } from "express";
import { requireRole } from "../middlewares/rbac.js";
import { requireAnyOperationScope, requireOperationScope } from "../middlewares/operationsAccess.js";
import { requireAuth } from "../middlewares/auth.js";
import { createEvent, deleteEvent, getEventById, getOperationsAgendaExport, listEvents, updateEvent } from "../controllers/events.controller.js";
import { request77FirstKit } from "../controllers/first77.controller.js";
import { createRegion, deleteRegion, listRegions, listRegionsAdmin, updateRegion } from "../controllers/regions.controller.js";
import {
  addVenueProducer,
  createVenue,
  deleteAdminVenue,
  deleteVenue,
  getAdminVenueDeletionImpact,
  getAdminVenueOverview,
  getAdminVenueVisibilityImpact,
  getVenueById,
  listOperationsVenues,
  listVenueProducers,
  listVenues,
  removeVenueManager,
  removeVenueProducer,
  revokeMyVenueAccess,
  updateAdminVenueVisibility,
  updateVenue
} from "../controllers/venues.controller.js";
import {
  createArtist,
  deleteArtist,
  followArtist,
  getArtistById,
  getArtistProfile,
  listArtists,
  unfollowArtist,
  updateArtist
} from "../controllers/artists.controller.js";
import { devLoginAdmin, forgotPassword, login, logout, me, refresh, register, resetPassword } from "../controllers/auth.controller.js";
import { createCommonUser, createProducerUser, listCommonUsers, listProducerUsers, setReservedUsernamePermission } from "../controllers/users.controller.js";
import { listMyRadar, markEventInRadar, unmarkEventFromRadar } from "../controllers/radar.controller.js";
import { listMyHistory, markEventAsAttended, unmarkEventAsAttended } from "../controllers/history.controller.js";
import { listMyAchievements } from "../controllers/achievements.controller.js";
import { createPelaHora, createPelaHoraShare, deletePelaHora, getPelaHoraById, getPublicPelaHoraShare, listPelaHora, revokePelaHoraShare, suggestPelaHora } from "../controllers/pelaHora.controller.js";
import {
  createAdCampaign,
  createAdCreative,
  getAdCarouselDelivery,
  getAdsActivity,
  getAdDelivery,
  getAdsHealth,
  getAdsReport,
  getVenueAdsSummary,
  listAdCampaigns,
  redirectDeliveredClick,
  trackAdClick,
  trackDeliveredImpression,
  trackAdImpression,
  updateAdCampaign,
  updateAdCreative
} from "../controllers/ads.controller.js";
import { getAudienceSummary, trackAudienceVisit } from "../controllers/audience.controller.js";
import { getImpactSummary, trackAnalyticsEvent } from "../controllers/analytics.controller.js";
import { getMyRadarReminderStatus, trackRadarReminderClick, updateMyRadarReminderPreference } from "../controllers/radarReminders.controller.js";
import {
  activateToNaPista,
  deactivateToNaPista,
  deliverToNaPistaSuggestion,
  getOperationsNotificationsOverview,
  getPushStatus,
  getToNaPistaStatus,
  sendTestPush,
  subscribePush,
  unsubscribePush
} from "../controllers/push.controller.js";
import {
  createAcquisitionInteraction,
  createAcquisitionLead,
  createAcquisitionEventSource,
  convertAcquisitionLeadToVenue,
  deleteAcquisitionLead,
  deleteAcquisitionEventSource,
  getAcquisitionAnalytics,
  getAcquisitionLeadTimeline,
  listAcquisitionLeads,
  updateAcquisitionLead,
  updateAcquisitionEventSource
} from "../controllers/acquisition.controller.js";
import { createAcquisitionVenueDraft, verifyAcquisitionLeadIdentity } from "../controllers/acquisitionProfile.controller.js";
import { getAcquisitionVenuesToMonitor, listAcquisitionEventCandidates, publishAcquisitionEventCandidate, publishAcquisitionPeriod, reviewAcquisitionEventCandidate, searchAcquisitionExistingEvents, submitAcquisitionEventCandidates, updateAcquisitionEventTimelineTitle, verifyGarimpeiroVenue, withdrawAcquisitionEventCandidate } from "../controllers/eventCandidates.controller.js";
import { createAcquisitionDefaultPoster, listAcquisitionDefaultPosters, updateAcquisitionDefaultPoster } from "../controllers/acquisitionDefaultPosters.controller.js";
import { latestAcquisitionBatch, listGarimpeiroGlobalSources, runAcquisitionLeadCapture, runAcquisitionSourceManual, startAcquisitionBatch, updateGarimpeiroGlobalSource } from "../controllers/acquisitionCapture.controller.js";
import { createClaimRequest, decideClaim, getOperationsClaimDetail, listClaims, listMyClaims, listOperationsClaims } from "../controllers/claims.controller.js";
import { getOperationsModerationQueue, getOperationsSettingsOverview, listOperationsAccessGrants, setOperationsAccessGrant } from "../controllers/operations.controller.js";
import { getOperationsConfirmationOptions, getOperationsRegistrationOptions, getOperationsWebAuthnStatus, verifyOperationsConfirmation, verifyOperationsRegistration } from "../controllers/operationsWebauthn.controller.js";
import { createStrategicPartner, listPublicStrategicPartners, listStrategicPartners, updateStrategicPartner } from "../controllers/strategicPartners.controller.js";
import { createOperationsCommunicationMessage, listOperationsCommunicationMessages, listOperationsCommunicationRecipients, listOperationsCommunicationTemplates, sendOperationsCommunicationMessage, updateOperationsCommunicationMessage } from "../controllers/operationsCommunications.controller.js";
import { bootstrapLegalDocumentCatalogue, createLegalDocument, createLegalDocumentVersion, getLegalDocumentVersionImpact, listLegalDocuments, transitionLegalDocumentVersion } from "../controllers/legalDocuments.controller.js";
import { acceptMyLegalDocuments, getMyLegalDocuments, getMyLegalRequirements } from "../controllers/legalAcceptances.controller.js";
import { cancelOperationsLegalSignature, confirmMyLegalSignature, createOperationsLegalSignature, declineMyLegalSignature, getMyLegalSignature, listMyLegalSignatures, listOperationsLegalSignatures, requestMyLegalSignatureCode, resendOperationsLegalSignatureInvitation } from "../controllers/legalSignatures.controller.js";
import { cancelCommercialAgreement, createCommercialAgreement, issueCommercialAgreement, listCommercialAgreements, listMyCommercialAgreements, submitMyCommercialAgreementDetails } from "../controllers/commercialAgreements.controller.js";
import { uploadImage } from "../controllers/uploads.controller.js";
import { createVenueImageAsset } from "../controllers/venueImageAssets.controller.js";
import { imageUpload } from "../middlewares/upload.js";
import { createRateLimiter } from "../middlewares/rateLimit.js";
import { requireFeatureFlag } from "../middlewares/featureFlags.js";
import { requireAdvertiserCampaignWrite } from "../middlewares/advertiserAccess.js";
import { requireArtistWrite } from "../middlewares/artistAccess.js";
import { getArtistEpk, getMyArtistProfile, listMyArtists, updateMyArtistProfile } from "../controllers/artistEpk.controller.js";
import { createArtistBookingRequest, listArtistBookingRequests, updateArtistBookingStatus } from "../controllers/artistBookings.controller.js";
import { createArtistMedia, deleteArtistMedia, listMyArtistMedia, updateArtistMedia } from "../controllers/artistMedia.controller.js";
import { revokeMySessions, updateMyLocation, updateMyPassword, updateMyProfile, uploadMyAvatar } from "../controllers/profile.controller.js";
import { getArtistInsights } from "../controllers/artistInsights.controller.js";
import { listAdPlacements } from "../controllers/adPlacements.controller.js";
import { uploadAdCreativeAsset } from "../controllers/adCreativeUploads.controller.js";
import {
  createAdvertiserAccount,
  createAdvertiserMembership,
  getAdvertiserAccount,
  listAdvertiserAccounts,
  listAdvertiserMemberships,
  approveAdvertiserAccessRequest,
  rejectAdvertiserAccessRequest,
  revokeAdvertiserMembership,
  setCampaignAdvertiserAccount,
  updateAdvertiserAccount,
  updateAdvertiserMembership
} from "../controllers/advertiserAccounts.controller.js";
import { approveAdReview, getAdReviewHistory, listAdReviewQueue, rejectAdReview, requestAdReviewChanges, submitAdReview } from "../controllers/adReviews.controller.js";
import { createMyAdvertiserCampaign, createMyAdvertiserCreative, deleteMyAdvertiserCampaign, duplicateMyAdvertiserCampaign, endMyAdvertiserCampaign, listMyAdvertiserAccessRequests, listMyAdvertiserAccounts, listMyAdvertiserCampaigns, requestMyAdvertiserAccess, setMyAdvertiserCampaignLifecycle, submitMyAdvertiserReview, updateMyAdvertiserCampaign, updateMyAdvertiserCreative } from "../controllers/advertiserPortal.controller.js";
import { decideMyArtistInvitation, inviteArtistTeamMember, listArtistTeam, listMyArtistInvitations, revokeArtistTeamMember, updateArtistTeamMember } from "../controllers/artistTeam.controller.js";
import { allocateMyWalletCredits, createMyPaymentOrder, getAdsBillingOperations, getMyAdvertiserWallet, getMyPaymentOrder, grantAdminExperienceCredits, processAdminMockPaymentOrder, processMyMockPaymentOrder } from "../controllers/adPayments.controller.js";
import { requireLegalDocumentAcceptance } from "../middlewares/legalDocumentAcceptance.js";
import { actOnOperationsPrivacyRequest, createMyDeletionRequest, createMyPrivacyRequest, exportMyPrivacyData, getMyPrivacyOverview, getMyRegionalAdsDecision, getOperationsPrivacyRequestDetail, getPrivacyRetentionPreviewForAdmin, getSecurityReadinessForAdmin, listAuditLogs, listOperationsPrivacyRequests, listPrivacyRequests, setMyPrivacyConsent, setMyRegionalAdsDecision, updatePrivacyRequest } from "../controllers/privacy.controller.js";
import {
  addVenueMenuInteraction,
  archiveVenueMenuItem,
  createVenueMenuItem,
  importVenueMenuItems,
  getManagedVenueMenu,
  getPublicVenueMenu,
  removeVenueMenuInteraction,
  reorderVenueMenuItems,
  restoreVenueMenuItem,
  updateVenueMenu,
  updateVenueMenuItem
} from "../controllers/venueMenus.controller.js";

export const router = Router();

const canManageEvents = [requireAuth, requireRole(["admin", "producer", "venue_manager"])];
const canManageCatalog = [requireAuth, requireRole(["admin", "producer"])];
const canManageHouseOps = [requireAuth, requireRole(["admin", "venue_manager"])];
const canReviewClaims = [requireAuth, requireRole(["admin"])];
const canManageAds = [requireAuth, requireRole(["admin"])];
const canManageAdvertiserAccounts = [
  ...canManageAds,
  requireFeatureFlag("ADS_ADVERTISER_ACCOUNTS_ENABLED")
];
const canViewAdPlacementCatalog = [
  ...canManageAds,
  requireFeatureFlag("ADS_PLACEMENT_CATALOG_ENABLED")
];
const canUploadAdCreativeToR2 = [
  ...canManageAds,
  requireFeatureFlag("ADS_R2_CREATIVE_UPLOAD_ENABLED")
];
const canManageAdReviews = [...canManageAds, requireFeatureFlag("ADS_REVIEW_WORKFLOW_ENABLED")];
const canManageAcquisition = [requireAuth, requireRole(["admin"])];
const canManageStrategicPartners = [requireAuth, requireOperationScope("partners")];
const canManageOperationsCommunications = [requireAuth, requireOperationScope("communications")];
const canManageLegalDocuments = [requireAuth, requireOperationScope("documents")];
// Contract issue is intentionally distinct from generic document management.
// A delegated operator may prepare a commercial agreement without receiving
// permission to choose arbitrary legal documents or inspect claim signatures.
const canManageCommercialAgreements = [
  requireAuth,
  requireOperationScope("commercial_contracts"),
  requireFeatureFlag("CONTRACTUAL_SIGNATURES_ENABLED"),
  requireFeatureFlag("CONTRACTUAL_ADVERTISING_SIGNATURES_ENABLED")
];
const canUploadImages = [requireAuth, requireRole(["admin", "producer", "venue_manager"])];
const canManageVenueMenus = [requireAuth, requireRole(["admin", "producer", "venue_manager"]), requireFeatureFlag("VENUE_MENU_ENABLED")];
const authLimiter = createRateLimiter({
  keyPrefix: "auth",
  windowMs: 60_000,
  max: 8,
  message: "Muitas tentativas de autenticacao. Aguarde 1 minuto."
});
const claimsLimiter = createRateLimiter({
  keyPrefix: "claims",
  windowMs: 60_000,
  max: 15,
  message: "Muitas solicitacoes de reivindicacao. Aguarde 1 minuto."
});
const uploadLimiter = createRateLimiter({
  keyPrefix: "uploads",
  windowMs: 60_000,
  max: 20,
  message: "Muitos uploads em pouco tempo. Aguarde 1 minuto."
});
const adsTrackLimiter = createRateLimiter({
  keyPrefix: "ads-track",
  windowMs: 60_000,
  max: 60,
  message: "Muitas interacoes de anuncio no momento. Aguarde alguns segundos."
});
const operationsCommunicationsLimiter = createRateLimiter({
  keyPrefix: "operations-communications",
  windowMs: 60_000,
  max: 20,
  message: "Muitas ações de comunicação em pouco tempo. Aguarde um instante."
});
const passwordRecoveryLimiter = createRateLimiter({
  keyPrefix: "password-recovery",
  windowMs: 15 * 60_000,
  max: 5,
  message: "Muitas tentativas de recuperação. Aguarde alguns minutos."
});
const menuInteractionLimiter = createRateLimiter({
  keyPrefix: "menu-interaction",
  windowMs: 60_000,
  max: 30,
  message: "Muitas interacoes no cardapio. Aguarde um instante."
});
const adsDeliveryLimiter = createRateLimiter({
  keyPrefix: "ads-delivery",
  windowMs: 60_000,
  max: 60,
  message: "Muitas solicitacoes de anuncio no momento. Aguarde alguns segundos."
});
const paymentLimiter = createRateLimiter({
  keyPrefix: "ads-payment",
  windowMs: 60_000,
  max: 12,
  message: "Muitas operacoes de pagamento em pouco tempo. Aguarde um minuto."
});
const artistBookingLimiter = createRateLimiter({ keyPrefix: "artist-booking", windowMs: 60_000, max: 8, message: "Muitas solicitacoes enviadas. Aguarde um minuto." });
const analyticsTrackLimiter = createRateLimiter({
  keyPrefix: "analytics-track",
  windowMs: 60_000,
  max: 240,
  message: "Muitas interacoes no momento. Aguarde alguns segundos."
});
const pushLimiter = createRateLimiter({
  keyPrefix: "push",
  windowMs: 60_000,
  max: 30,
  message: "Muitas atualizacoes de notificacao no momento. Aguarde alguns segundos."
});
const privacyRequestLimiter = createRateLimiter({
  keyPrefix: "privacy-request",
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: "Muitas solicitações de privacidade em pouco tempo. Aguarde antes de tentar novamente."
});
const privacySensitiveActionLimiter = createRateLimiter({
  keyPrefix: "privacy-sensitive-action",
  windowMs: 24 * 60 * 60 * 1000,
  max: 2,
  message: "Por segurança, aguarde antes de repetir esta operação de privacidade."
});

router.post("/auth/register", authLimiter, register);
router.post("/auth/login", authLimiter, login);
router.post("/auth/password/forgot", passwordRecoveryLimiter, forgotPassword);
router.post("/auth/password/reset", passwordRecoveryLimiter, resetPassword);
router.post("/auth/dev/admin", authLimiter, devLoginAdmin);
router.post("/auth/refresh", authLimiter, refresh);
router.post("/auth/logout", authLimiter, logout);
router.get("/auth/me", requireAuth, me);
router.post("/me/profile/avatar", requireAuth, uploadLimiter, imageUpload.single("file"), uploadMyAvatar);
router.patch("/me/profile", requireAuth, updateMyProfile);
router.patch("/me/profile/location", requireAuth, updateMyLocation);
router.patch("/me/profile/password", requireAuth, authLimiter, updateMyPassword);
router.post("/me/security/revoke-sessions", requireAuth, privacySensitiveActionLimiter, revokeMySessions);
router.get("/me/privacy", requireAuth, getMyPrivacyOverview);
router.get("/me/privacy/regional-ads-decision", requireAuth, getMyRegionalAdsDecision);
router.get("/me/legal-documents", requireAuth, getMyLegalDocuments);
router.get("/me/legal-documents/requirements", requireAuth, getMyLegalRequirements);
router.post("/me/legal-documents/acceptances", requireAuth, privacySensitiveActionLimiter, acceptMyLegalDocuments);
router.get("/me/legal-signatures", requireAuth, listMyLegalSignatures);
router.get("/me/legal-signatures/:participantId", requireAuth, getMyLegalSignature);
router.post("/me/legal-signatures/:participantId/request-code", requireAuth, privacySensitiveActionLimiter, requestMyLegalSignatureCode);
router.post("/me/legal-signatures/:participantId/confirm", requireAuth, privacySensitiveActionLimiter, confirmMyLegalSignature);
router.post("/me/legal-signatures/:participantId/decline", requireAuth, privacySensitiveActionLimiter, declineMyLegalSignature);
router.post("/me/privacy/consents/:purpose", requireAuth, privacyRequestLimiter, setMyPrivacyConsent);
router.post("/me/privacy/regional-ads-decision", requireAuth, privacyRequestLimiter, setMyRegionalAdsDecision);
router.post("/me/privacy/requests", requireAuth, privacyRequestLimiter, createMyPrivacyRequest);
router.post("/me/privacy/export", requireAuth, privacySensitiveActionLimiter, exportMyPrivacyData);
router.post("/me/privacy/deletion-request", requireAuth, privacySensitiveActionLimiter, createMyDeletionRequest);
router.get("/admin/privacy-requests", requireAuth, requireRole(["admin"]), listPrivacyRequests);
router.patch("/admin/privacy-requests/:id", requireAuth, requireRole(["admin"]), updatePrivacyRequest);
router.get("/admin/operations/privacy-requests", requireAuth, requireOperationScope("privacy"), listOperationsPrivacyRequests);
router.get("/admin/operations/privacy-requests/:id", requireAuth, requireOperationScope("privacy"), getOperationsPrivacyRequestDetail);
router.post("/admin/operations/privacy-requests/:id/actions", requireAuth, requireOperationScope("privacy"), actOnOperationsPrivacyRequest);
router.get("/admin/privacy-retention/preview", requireAuth, requireRole(["admin"]), getPrivacyRetentionPreviewForAdmin);
router.get("/admin/audit-logs", requireAuth, requireOperationScope("audit"), listAuditLogs);
router.get("/admin/security-readiness", requireAuth, requireRole(["admin"]), getSecurityReadinessForAdmin);
router.get("/admin/users", requireAuth, requireRole(["admin"]), listCommonUsers);
router.post("/admin/users", requireAuth, requireRole(["admin"]), authLimiter, createCommonUser);
router.patch("/admin/users/:id/reserved-username-permission", requireAuth, requireRole(["admin"]), setReservedUsernamePermission);
router.post("/analytics/visit", trackAudienceVisit);
router.post("/analytics/events", analyticsTrackLimiter, trackAnalyticsEvent);
router.get("/analytics/audience-summary", requireAuth, requireRole(["admin", "producer", "venue_manager"]), getAudienceSummary);
router.get("/analytics/impact-summary", requireAuth, requireRole(["admin", "producer", "venue_manager"]), getImpactSummary);
router.post("/push/subscribe", pushLimiter, subscribePush);
router.post("/push/unsubscribe", pushLimiter, unsubscribePush);
router.get("/push/status", getPushStatus);
router.get("/admin/operations/notifications", requireAuth, requireOperationScope("notifications"), getOperationsNotificationsOverview);
router.get("/admin/operations/moderation", requireAuth, requireOperationScope("catalog"), getOperationsModerationQueue);
router.get("/admin/operations/settings", requireAuth, requireOperationScope("settings"), getOperationsSettingsOverview);
router.get("/admin/operations/partners", ...canManageStrategicPartners, listStrategicPartners);
router.post("/admin/operations/partners", ...canManageStrategicPartners, createStrategicPartner);
router.patch("/admin/operations/partners/:id", ...canManageStrategicPartners, updateStrategicPartner);
router.post("/admin/operations/partners/uploads/logo", ...canManageStrategicPartners, uploadLimiter, imageUpload.single("file"), uploadImage);
router.get("/admin/operations/communications/messages", ...canManageOperationsCommunications, listOperationsCommunicationMessages);
router.get("/admin/operations/communications/recipients", ...canManageOperationsCommunications, listOperationsCommunicationRecipients);
router.get("/admin/operations/communications/templates", ...canManageOperationsCommunications, listOperationsCommunicationTemplates);
router.post("/admin/operations/communications/messages", ...canManageOperationsCommunications, operationsCommunicationsLimiter, createOperationsCommunicationMessage);
router.patch("/admin/operations/communications/messages/:id", ...canManageOperationsCommunications, operationsCommunicationsLimiter, updateOperationsCommunicationMessage);
router.post("/admin/operations/communications/messages/:id/send", ...canManageOperationsCommunications, operationsCommunicationsLimiter, sendOperationsCommunicationMessage);
router.get("/admin/operations/documents", ...canManageLegalDocuments, listLegalDocuments);
router.get("/admin/operations/documents/:id/versions/:versionId/impact", ...canManageLegalDocuments, getLegalDocumentVersionImpact);
router.post("/admin/operations/documents/bootstrap", ...canManageLegalDocuments, bootstrapLegalDocumentCatalogue);
router.post("/admin/operations/documents", ...canManageLegalDocuments, createLegalDocument);
router.post("/admin/operations/documents/:id/versions", ...canManageLegalDocuments, createLegalDocumentVersion);
router.patch("/admin/operations/documents/:id/versions/:versionId/status", ...canManageLegalDocuments, transitionLegalDocumentVersion);
router.get("/admin/operations/signatures", ...canManageLegalDocuments, listOperationsLegalSignatures);
router.post("/admin/operations/signatures", ...canManageLegalDocuments, privacySensitiveActionLimiter, createOperationsLegalSignature);
router.post("/admin/operations/signatures/:id/cancel", ...canManageLegalDocuments, privacySensitiveActionLimiter, cancelOperationsLegalSignature);
router.post("/admin/operations/signatures/:id/resend", ...canManageLegalDocuments, privacySensitiveActionLimiter, resendOperationsLegalSignatureInvitation);
router.get("/ads/advertiser-accounts/:accountId/commercial-agreements", ...canManageCommercialAgreements, listCommercialAgreements);
router.post("/ads/advertiser-accounts/:accountId/commercial-agreements", ...canManageCommercialAgreements, createCommercialAgreement);
router.post("/ads/commercial-agreements/:id/issue", ...canManageCommercialAgreements, privacySensitiveActionLimiter, issueCommercialAgreement);
router.post("/ads/commercial-agreements/:id/cancel", ...canManageCommercialAgreements, privacySensitiveActionLimiter, cancelCommercialAgreement);
router.get("/admin/operations/access-grants", requireAuth, requireRole(["admin"]), listOperationsAccessGrants);
router.put("/admin/operations/access-grants", requireAuth, requireRole(["admin"]), setOperationsAccessGrant);
router.get("/admin/operations/webauthn/status", requireAuth, requireAnyOperationScope, getOperationsWebAuthnStatus);
router.get("/admin/operations/webauthn/registration-options", requireAuth, requireAnyOperationScope, getOperationsRegistrationOptions);
router.post("/admin/operations/webauthn/registration-verify", requireAuth, requireAnyOperationScope, verifyOperationsRegistration);
router.get("/admin/operations/webauthn/confirmation-options", requireAuth, requireAnyOperationScope, getOperationsConfirmationOptions);
router.post("/admin/operations/webauthn/confirmation-verify", requireAuth, requireAnyOperationScope, verifyOperationsConfirmation);
router.post("/push/to-na-pista/activate", requireAuth, pushLimiter, activateToNaPista);
router.post("/push/to-na-pista/deactivate", pushLimiter, deactivateToNaPista);
router.get("/push/to-na-pista/status", pushLimiter, getToNaPistaStatus);
router.post("/push/to-na-pista/notify", pushLimiter, deliverToNaPistaSuggestion);
router.post("/push/test", requireAuth, requireRole(["admin"]), pushLimiter, sendTestPush);
router.get("/acquisition/leads", ...canManageAcquisition, listAcquisitionLeads);
router.get("/acquisition/monitoring/venues", ...canManageAcquisition, getAcquisitionVenuesToMonitor);
router.get("/acquisition/existing-events", ...canManageAcquisition, searchAcquisitionExistingEvents);
router.get("/acquisition/event-candidates", ...canManageAcquisition, listAcquisitionEventCandidates);
router.post("/acquisition/event-candidates", ...canManageAcquisition, submitAcquisitionEventCandidates);
router.patch("/acquisition/event-candidates/:id/editorial-review", ...canManageAcquisition, reviewAcquisitionEventCandidate);
router.patch("/acquisition/event-candidates/:id/timeline-title", ...canManageAcquisition, updateAcquisitionEventTimelineTitle);
router.post("/acquisition/discovered-venues/:id/verify", ...canManageAcquisition, verifyGarimpeiroVenue);
router.post("/acquisition/event-candidates/:id/publish", ...canManageAcquisition, publishAcquisitionEventCandidate);
router.post("/acquisition/event-candidates/publish-period", ...canManageAcquisition, publishAcquisitionPeriod);
router.post("/acquisition/event-candidates/:id/withdraw", ...canManageAcquisition, withdrawAcquisitionEventCandidate);
router.get("/acquisition/default-posters", ...canManageAcquisition, listAcquisitionDefaultPosters);
router.post("/acquisition/default-posters", ...canManageAcquisition, uploadLimiter, imageUpload.single("file"), createAcquisitionDefaultPoster);
router.patch("/acquisition/default-posters/:id", ...canManageAcquisition, updateAcquisitionDefaultPoster);
router.post("/acquisition/event-sources/:sourceId/run-manual", ...canManageAcquisition, runAcquisitionSourceManual);
router.post("/acquisition/leads/:id/event-capture", ...canManageAcquisition, runAcquisitionLeadCapture);
router.get("/acquisition/capture-batch", ...canManageAcquisition, latestAcquisitionBatch);
router.post("/acquisition/capture-batch", ...canManageAcquisition, startAcquisitionBatch);
router.get("/acquisition/global-sources", ...canManageAcquisition, listGarimpeiroGlobalSources);
router.patch("/acquisition/global-sources/:key", ...canManageAcquisition, updateGarimpeiroGlobalSource);
router.get("/acquisition/analytics", ...canManageAcquisition, getAcquisitionAnalytics);
router.post("/acquisition/leads", ...canManageAcquisition, createAcquisitionLead);
router.post("/acquisition/leads/:id/event-sources", ...canManageAcquisition, createAcquisitionEventSource);
router.patch("/acquisition/leads/:id/event-sources/:sourceId", ...canManageAcquisition, updateAcquisitionEventSource);
router.delete("/acquisition/leads/:id/event-sources/:sourceId", ...canManageAcquisition, deleteAcquisitionEventSource);
router.get("/acquisition/leads/:id/timeline", ...canManageAcquisition, getAcquisitionLeadTimeline);
router.patch("/acquisition/leads/:id", ...canManageAcquisition, updateAcquisitionLead);
router.post("/acquisition/leads/:id/convert-to-venue", ...canManageAcquisition, convertAcquisitionLeadToVenue);
router.post("/acquisition/leads/:id/prepare-venue-draft", ...canManageAcquisition, createAcquisitionVenueDraft);
router.post("/acquisition/leads/:id/verify-identity", ...canManageAcquisition, verifyAcquisitionLeadIdentity);
router.delete("/acquisition/leads/:id", ...canManageAcquisition, deleteAcquisitionLead);
router.post("/acquisition/leads/:id/interactions", ...canManageAcquisition, createAcquisitionInteraction);
router.get("/me/claims", requireAuth, listMyClaims);
router.post("/me/claims", requireAuth, requireLegalDocumentAcceptance((req) => req.body?.targetType === "venue" ? "venue_claim" : "artist_claim"), claimsLimiter, createClaimRequest);
router.get("/claims", requireAuth, requireOperationScope("claims"), listClaims);
router.patch("/claims/:id/decision", requireAuth, requireOperationScope("claims"), decideClaim);
router.get("/admin/operations/claims", requireAuth, requireOperationScope("claims"), listOperationsClaims);
router.get("/admin/operations/claims/:id", requireAuth, requireOperationScope("claims"), getOperationsClaimDetail);
router.get("/me/radar", requireAuth, listMyRadar);
router.get("/me/radar/reminders", requireAuth, getMyRadarReminderStatus);
router.patch("/me/radar/reminders/preferences", requireAuth, updateMyRadarReminderPreference);
router.post("/me/radar/reminders/:reminderId/click", requireAuth, trackRadarReminderClick);
router.post("/me/radar/:eventId", requireAuth, markEventInRadar);
router.delete("/me/radar/:eventId", requireAuth, unmarkEventFromRadar);
router.get("/me/history", requireAuth, listMyHistory);
router.post("/me/history/:eventId", requireAuth, markEventAsAttended);
router.delete("/me/history/:eventId", requireAuth, unmarkEventAsAttended);
router.get("/me/achievements", requireAuth, listMyAchievements);
router.get("/me/advertiser-accounts", requireAuth, requireFeatureFlag("ADS_ADVERTISER_ACCOUNTS_ENABLED"), listMyAdvertiserAccounts);
router.get("/me/advertiser-access-requests", requireAuth, requireFeatureFlag("ADS_ADVERTISER_ACCOUNTS_ENABLED"), listMyAdvertiserAccessRequests);
router.post("/me/advertiser-access-requests", requireAuth, requireLegalDocumentAcceptance("advertiser_access"), requireFeatureFlag("ADS_ADVERTISER_ACCOUNTS_ENABLED"), requestMyAdvertiserAccess);
router.get("/me/advertiser-accounts/:accountId/campaigns", requireAuth, requireFeatureFlag("ADS_ADVERTISER_ACCOUNTS_ENABLED"), listMyAdvertiserCampaigns);
router.get("/me/advertiser-accounts/:accountId/commercial-agreements", requireAuth, requireFeatureFlag("CONTRACTUAL_SIGNATURES_ENABLED"), requireFeatureFlag("CONTRACTUAL_ADVERTISING_SIGNATURES_ENABLED"), listMyCommercialAgreements);
router.post("/me/commercial-agreements/:id/counterpart-details", requireAuth, requireFeatureFlag("CONTRACTUAL_SIGNATURES_ENABLED"), requireFeatureFlag("CONTRACTUAL_ADVERTISING_SIGNATURES_ENABLED"), submitMyCommercialAgreementDetails);
router.post("/me/advertiser-accounts/:accountId/campaigns", requireAuth, requireLegalDocumentAcceptance("advertiser_campaign"), requireFeatureFlag("ADS_ADVERTISER_ACCOUNTS_ENABLED"), createMyAdvertiserCampaign);
router.patch("/me/advertiser-campaigns/:campaignId", requireAuth, requireLegalDocumentAcceptance("advertiser_campaign"), requireFeatureFlag("ADS_ADVERTISER_ACCOUNTS_ENABLED"), updateMyAdvertiserCampaign);
router.delete("/me/advertiser-campaigns/:campaignId", requireAuth, requireFeatureFlag("ADS_ADVERTISER_ACCOUNTS_ENABLED"), deleteMyAdvertiserCampaign);
router.post("/me/advertiser-campaigns/:campaignId/end", requireAuth, requireFeatureFlag("ADS_ADVERTISER_ACCOUNTS_ENABLED"), endMyAdvertiserCampaign);
router.post("/me/advertiser-campaigns/:campaignId/duplicate", requireAuth, requireFeatureFlag("ADS_ADVERTISER_ACCOUNTS_ENABLED"), duplicateMyAdvertiserCampaign);
router.post("/me/advertiser-campaigns/:campaignId/lifecycle", requireAuth, requireFeatureFlag("ADS_ADVERTISER_ACCOUNTS_ENABLED"), setMyAdvertiserCampaignLifecycle);
router.post("/me/advertiser-campaigns/:campaignId/creatives", requireAuth, requireLegalDocumentAcceptance("advertiser_campaign"), requireFeatureFlag("ADS_ADVERTISER_ACCOUNTS_ENABLED"), createMyAdvertiserCreative);
router.patch("/me/advertiser-creatives/:creativeId", requireAuth, requireFeatureFlag("ADS_ADVERTISER_ACCOUNTS_ENABLED"), updateMyAdvertiserCreative);
router.post("/me/advertiser-reviews/:entityType/:id/submit", requireAuth, requireLegalDocumentAcceptance("advertiser_campaign"), requireFeatureFlag("ADS_REVIEW_WORKFLOW_ENABLED"), submitMyAdvertiserReview);
router.get("/me/advertiser-accounts/:accountId/wallet", requireAuth, requireFeatureFlag("ADS_CREDITS_PURCHASE_ENABLED"), getMyAdvertiserWallet);
router.post("/me/advertiser-accounts/:accountId/payment-orders", requireAuth, requireLegalDocumentAcceptance("patacos_purchase"), requireFeatureFlag("ADS_CREDITS_PURCHASE_ENABLED"), paymentLimiter, createMyPaymentOrder);
router.post("/me/advertiser-accounts/:accountId/wallet/allocate", requireAuth, requireLegalDocumentAcceptance("patacos_purchase"), requireFeatureFlag("ADS_CREDITS_PURCHASE_ENABLED"), paymentLimiter, allocateMyWalletCredits);
router.get("/me/advertiser-payment-orders/:id", requireAuth, requireFeatureFlag("ADS_CREDITS_PURCHASE_ENABLED"), getMyPaymentOrder);
router.post("/me/advertiser-payment-orders/:id/mock-process", requireAuth, requireFeatureFlag("ADS_CREDITS_PURCHASE_ENABLED"), paymentLimiter, processMyMockPaymentOrder);
router.get("/public/pela-hora/:token", getPublicPelaHoraShare);
router.get("/me/pela-hora", requireAuth, listPelaHora);
router.get("/me/pela-hora/suggest", requireAuth, suggestPelaHora);
router.get("/me/pela-hora/:id", requireAuth, getPelaHoraById);
router.post("/me/pela-hora", requireAuth, createPelaHora);
router.post("/me/pela-hora/:id/share", requireAuth, createPelaHoraShare);
router.delete("/me/pela-hora/:id/share", requireAuth, revokePelaHoraShare);
router.delete("/me/pela-hora/:id", requireAuth, deletePelaHora);
router.get("/users/producers", ...canManageHouseOps, listProducerUsers);
router.post("/users/producers", ...canManageHouseOps, createProducerUser);
router.get("/users/venue-managers", ...canManageHouseOps, listProducerUsers);
router.post("/users/venue-managers", ...canManageHouseOps, createProducerUser);

router.get("/events", listEvents);
router.get("/admin/operations/agenda-export", requireAuth, requireOperationScope("catalog"), getOperationsAgendaExport);
router.get("/events/:id", getEventById);
router.post("/events", ...canManageEvents, createEvent);
router.patch("/events/:id", ...canManageEvents, updateEvent);
router.delete("/events/:id", ...canManageEvents, deleteEvent);
router.post("/events/:id/77first", ...canManageEvents, request77FirstKit);
router.get("/regions", listRegions);
router.get("/admin/regions", ...canReviewClaims, listRegionsAdmin);
router.post("/admin/regions", ...canReviewClaims, createRegion);
router.patch("/admin/regions/:id", ...canReviewClaims, updateRegion);
router.delete("/admin/regions/:id", ...canReviewClaims, deleteRegion);
router.get("/venues", listVenues);
router.get("/admin/operations/venues", requireAuth, requireOperationScope("catalog"), listOperationsVenues);
router.get("/admin/venues/:id/overview", requireAuth, requireRole(["admin"]), getAdminVenueOverview);
router.get("/admin/venues/:id/visibility-impact", requireAuth, requireRole(["admin"]), getAdminVenueVisibilityImpact);
router.patch("/admin/venues/:id/visibility", requireAuth, requireRole(["admin"]), updateAdminVenueVisibility);
router.get("/admin/venues/:id/deletion-impact", requireAuth, requireRole(["admin"]), getAdminVenueDeletionImpact);
router.delete("/admin/venues/:id", requireAuth, requireRole(["admin"]), deleteAdminVenue);
router.get("/venues/:id", getVenueById);
router.get("/venues/:id/menu", requireFeatureFlag("VENUE_MENU_ENABLED"), getPublicVenueMenu);
router.get("/venues/:id/menu/manage", ...canManageVenueMenus, getManagedVenueMenu);
router.patch("/venues/:id/menu", ...canManageVenueMenus, updateVenueMenu);
router.post("/venues/:id/menu/items", ...canManageVenueMenus, createVenueMenuItem);
router.post("/venues/:id/menu/items/import", ...canManageVenueMenus, importVenueMenuItems);
router.patch("/venues/:id/menu/items/reorder", ...canManageVenueMenus, reorderVenueMenuItems);
router.patch("/venues/:id/menu/items/:itemId", ...canManageVenueMenus, updateVenueMenuItem);
router.delete("/venues/:id/menu/items/:itemId", ...canManageVenueMenus, archiveVenueMenuItem);
router.post("/venues/:id/menu/items/:itemId/restore", ...canManageVenueMenus, restoreVenueMenuItem);
router.post("/venues/:id/menu/items/:itemId/interactions/:type", requireAuth, requireFeatureFlag("VENUE_MENU_INTERACTIONS_ENABLED"), menuInteractionLimiter, addVenueMenuInteraction);
router.delete("/venues/:id/menu/items/:itemId/interactions/:type", requireAuth, requireFeatureFlag("VENUE_MENU_INTERACTIONS_ENABLED"), menuInteractionLimiter, removeVenueMenuInteraction);
router.post("/venues", ...canManageCatalog, createVenue);
router.patch("/venues/:id", ...canManageCatalog, updateVenue);
router.delete("/venues/:id", ...canManageCatalog, deleteVenue);
router.get("/venues/:id/producers", ...canManageHouseOps, listVenueProducers);
router.post("/venues/:id/producers", ...canManageHouseOps, addVenueProducer);
router.delete("/venues/:id/producers/:userId", ...canManageHouseOps, removeVenueProducer);
router.get("/venues/:id/managers", ...canManageHouseOps, listVenueProducers);
router.post("/venues/:id/managers", ...canManageHouseOps, addVenueProducer);
router.delete("/venues/:id/managers/:userId", ...canManageHouseOps, removeVenueManager);
router.delete("/venues/:id/my-access", requireAuth, requireRole(["venue_manager"]), revokeMyVenueAccess);
router.get("/artists", listArtists);
router.get("/artists/:id", getArtistById);
router.get("/artists/:id/profile", getArtistProfile);
router.get("/artist-epk/:ref", getArtistEpk);
router.post("/artist-bookings", requireFeatureFlag("ARTIST_BOOKING_REQUESTS_ENABLED"), artistBookingLimiter, createArtistBookingRequest);
router.post("/artists/:id/follow", requireAuth, followArtist);
router.delete("/artists/:id/follow", requireAuth, unfollowArtist);
router.post("/uploads/image", ...canUploadImages, uploadLimiter, imageUpload.single("file"), uploadImage);
router.post("/venues/image-assets", ...canUploadImages, requireFeatureFlag("VENUE_IMAGE_EDITOR_ENABLED", { defaultEnabled: true }), uploadLimiter, imageUpload.single("file"), createVenueImageAsset);
router.get("/strategic-partners", listPublicStrategicPartners);
router.post("/ads/uploads/creative", ...canUploadAdCreativeToR2, uploadLimiter, imageUpload.single("file"), uploadAdCreativeAsset);
router.post("/me/advertiser-uploads/creative", requireAuth, requireFeatureFlag("ADS_R2_CREATIVE_UPLOAD_ENABLED"), uploadLimiter, imageUpload.single("file"), requireAdvertiserCampaignWrite, uploadAdCreativeAsset);
router.post("/artists", ...canManageCatalog, createArtist);
router.patch("/artists/:id", ...canManageCatalog, updateArtist);
router.delete("/artists/:id", ...canManageCatalog, deleteArtist);
router.get("/me/artists", requireAuth, requireFeatureFlag("ARTIST_SELF_SERVICE_ENABLED"), listMyArtists);
router.get("/me/artists/:id/profile", requireAuth, requireFeatureFlag("ARTIST_SELF_SERVICE_ENABLED"), getMyArtistProfile);
router.patch("/me/artists/:id/profile", requireAuth, requireFeatureFlag("ARTIST_SELF_SERVICE_ENABLED"), updateMyArtistProfile);
router.get("/me/artists/:artistId/team", requireAuth, requireFeatureFlag("ARTIST_SELF_SERVICE_ENABLED"), listArtistTeam);
router.post("/me/artists/:artistId/team", requireAuth, requireFeatureFlag("ARTIST_SELF_SERVICE_ENABLED"), inviteArtistTeamMember);
router.patch("/me/artist-team/:id", requireAuth, requireFeatureFlag("ARTIST_SELF_SERVICE_ENABLED"), updateArtistTeamMember);
router.delete("/me/artist-team/:id", requireAuth, requireFeatureFlag("ARTIST_SELF_SERVICE_ENABLED"), revokeArtistTeamMember);
router.get("/me/artist-invitations", requireAuth, requireFeatureFlag("ARTIST_SELF_SERVICE_ENABLED"), listMyArtistInvitations);
router.patch("/me/artist-invitations/:id", requireAuth, requireFeatureFlag("ARTIST_SELF_SERVICE_ENABLED"), decideMyArtistInvitation);
router.post("/me/artists/:artistId/uploads/image", requireAuth, requireFeatureFlag("ARTIST_SELF_SERVICE_ENABLED"), uploadLimiter, imageUpload.single("file"), requireArtistWrite, uploadImage);
router.get("/me/artists/:artistId/bookings", requireAuth, requireFeatureFlag("ARTIST_BOOKING_REQUESTS_ENABLED"), listArtistBookingRequests);
router.patch("/me/artist-bookings/:id/status", requireAuth, requireFeatureFlag("ARTIST_BOOKING_REQUESTS_ENABLED"), updateArtistBookingStatus);
router.get("/me/artists/:artistId/media", requireAuth, requireFeatureFlag("ARTIST_MEDIA_GALLERY_ENABLED"), listMyArtistMedia);
router.post("/me/artists/:artistId/media", requireAuth, requireFeatureFlag("ARTIST_MEDIA_GALLERY_ENABLED"), createArtistMedia);
router.patch("/me/artist-media/:id", requireAuth, requireFeatureFlag("ARTIST_MEDIA_GALLERY_ENABLED"), updateArtistMedia);
router.delete("/me/artist-media/:id", requireAuth, requireFeatureFlag("ARTIST_MEDIA_GALLERY_ENABLED"), deleteArtistMedia);
router.get("/me/artists/:artistId/insights", requireAuth, requireFeatureFlag("ARTIST_INSIGHTS_ENABLED"), getArtistInsights);
router.get("/ads/slots/explore-between-days/carousel-delivery", adsDeliveryLimiter, getAdCarouselDelivery);
router.get("/ads/slots/:slot/delivery", adsDeliveryLimiter, getAdDelivery);
router.post("/ads/deliveries/:token/impression", adsTrackLimiter, trackDeliveredImpression);
router.get("/ads/deliveries/:token/click", adsTrackLimiter, redirectDeliveredClick);
router.post("/ads/track/impression", adsTrackLimiter, trackAdImpression);
router.post("/ads/track/click", adsTrackLimiter, trackAdClick);
router.get("/ads/report", ...canManageAds, getAdsReport);
router.get("/ads/health", ...canManageAds, getAdsHealth);
router.get("/ads/placements", ...canViewAdPlacementCatalog, listAdPlacements);
router.get("/ads/activity", ...canManageAds, getAdsActivity);
router.get("/ads/venue-summary", requireAuth, requireRole(["admin", "venue_manager"]), getVenueAdsSummary);
router.get("/ads/campaigns", ...canManageAds, listAdCampaigns);
router.post("/ads/campaigns", ...canManageAds, createAdCampaign);
router.patch("/ads/campaigns/:id", ...canManageAds, updateAdCampaign);
router.post("/ads/campaigns/:campaignId/creatives", ...canManageAds, createAdCreative);
router.patch("/ads/creatives/:id", ...canManageAds, updateAdCreative);
router.get("/ads/reviews/queue", ...canManageAdReviews, listAdReviewQueue);
router.get("/ads/reviews/:entityType/:id/history", ...canManageAdReviews, getAdReviewHistory);
router.post("/ads/reviews/:entityType/:id/submit", ...canManageAdReviews, submitAdReview);
router.post("/ads/reviews/:entityType/:id/approve", ...canManageAdReviews, approveAdReview);
router.post("/ads/reviews/:entityType/:id/request-changes", ...canManageAdReviews, requestAdReviewChanges);
router.post("/ads/reviews/:entityType/:id/reject", ...canManageAdReviews, rejectAdReview);
router.get("/ads/advertiser-accounts", ...canManageAdvertiserAccounts, listAdvertiserAccounts);
router.get("/ads/advertiser-accounts/:id", ...canManageAdvertiserAccounts, getAdvertiserAccount);
router.post("/ads/advertiser-accounts", ...canManageAdvertiserAccounts, createAdvertiserAccount);
router.patch("/ads/advertiser-accounts/:id", ...canManageAdvertiserAccounts, updateAdvertiserAccount);
router.post("/ads/advertiser-accounts/:id/approve-access", ...canManageAdvertiserAccounts, approveAdvertiserAccessRequest);
router.post("/ads/advertiser-accounts/:id/reject-access", ...canManageAdvertiserAccounts, rejectAdvertiserAccessRequest);
router.get("/ads/advertiser-accounts/:accountId/memberships", ...canManageAdvertiserAccounts, listAdvertiserMemberships);
router.post("/ads/advertiser-accounts/:accountId/memberships", ...canManageAdvertiserAccounts, createAdvertiserMembership);
router.patch("/ads/advertiser-memberships/:id", ...canManageAdvertiserAccounts, updateAdvertiserMembership);
router.delete("/ads/advertiser-memberships/:id", ...canManageAdvertiserAccounts, revokeAdvertiserMembership);
router.patch("/ads/campaigns/:id/advertiser-account", ...canManageAdvertiserAccounts, setCampaignAdvertiserAccount);
router.get("/ads/billing", ...canManageAds, requireFeatureFlag("ADS_CREDITS_PURCHASE_ENABLED"), getAdsBillingOperations);
router.post("/ads/advertiser-accounts/:accountId/experience-grants", ...canManageAds, requireFeatureFlag("ADS_CREDITS_PURCHASE_ENABLED"), grantAdminExperienceCredits);
router.post("/ads/payment-orders/:id/mock-process", ...canManageAds, requireFeatureFlag("ADS_CREDITS_PURCHASE_ENABLED"), paymentLimiter, processAdminMockPaymentOrder);
