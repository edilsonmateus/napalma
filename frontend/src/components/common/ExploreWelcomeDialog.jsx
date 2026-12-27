import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowDownToLine, X } from "lucide-react";
import { useAuthStore } from "../../store/authStore";
import { isStandalonePwa, promptInstallApp, subscribeInstallPrompt } from "../../utils/installPrompt";
import "../../styles/explore-welcome.css";

const welcomeStorageKey = "77gira:explore-welcome-dismissed";
let dismissedInMemory = false;
let installedInBrowser = false;

function welcomeDismissed() {
  try {
    return dismissedInMemory || localStorage.getItem(welcomeStorageKey) === "true";
  } catch {
    return dismissedInMemory;
  }
}

function mobileInstallOption() {
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "apple";
  return /Android/i.test(navigator.userAgent) ? "browser" : null;
}

function WelcomeDialog({ showAccountActions, installOption, onDismiss }) {
  const dialogRef = useRef(null);
  const location = useLocation();
  const returnLocation = { from: `${location.pathname}${location.search}${location.hash}` };
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  async function installApp() {
    if (installOption !== "native") {
      setShowInstallGuide(true);
      return;
    }
    setInstalling(true);
    const choice = await promptInstallApp();
    if (choice?.outcome === "accepted") {
      onDismiss();
      return;
    }
    setInstalling(false);
    setShowInstallGuide(true);
  }

  return (
    <dialog
      ref={dialogRef}
      className="explore-welcome"
      aria-labelledby="explore-welcome-title"
      aria-describedby="explore-welcome-description"
      onCancel={(event) => { event.preventDefault(); onDismiss(); }}
    >
      <button className="explore-welcome-close" type="button" onClick={onDismiss} aria-label="Fechar boas-vindas">
        <X size={20} aria-hidden="true" />
      </button>
      <img className="explore-welcome-logo" src="/assets/brand/logoBase77Gira.svg" alt="" width={96} />
      <h2 id="explore-welcome-title">{showAccountActions ? "Boas-vindas à 77Gira" : "Leve a 77Gira com você"}</h2>
      <p id="explore-welcome-description">{showAccountActions
        ? "Encontre rodas de samba e pagode em São Paulo. Crie sua conta gratuita para guardar seus eventos no Radar."
        : "Instale o app para abrir a agenda de sambas direto da tela inicial."}</p>
      {showAccountActions ? (
        <div className="explore-welcome-account">
          <Link className="explore-welcome-primary" to="/signup" state={returnLocation} onClick={onDismiss}>Criar conta</Link>
          <Link className="explore-welcome-secondary" to="/login" state={returnLocation} onClick={onDismiss}>Entrar</Link>
        </div>
      ) : null}
      {installOption || installing || showInstallGuide ? (
        <div className="explore-welcome-install">
          <button
            className={showAccountActions ? "explore-welcome-secondary" : "explore-welcome-primary"}
            type="button"
            onClick={installApp}
            disabled={installing || (!installOption && showInstallGuide)}
            aria-controls="explore-welcome-install-guide"
            aria-expanded={showInstallGuide}
          >
            <ArrowDownToLine size={18} aria-hidden="true" /> {installing ? "Abrindo instalação…" : "Instalar app"}
          </button>
          <p id="explore-welcome-install-guide" hidden={!showInstallGuide} role="status">
            {installOption === "apple"
              ? <>No Safari, toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>.</>
              : <>No menu do navegador, procure <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.</>}
          </p>
        </div>
      ) : null}
      <button className="explore-welcome-skip" type="button" onClick={onDismiss}>Continuar explorando</button>
    </dialog>
  );
}

export default function ExploreWelcomeDialog() {
  const user = useAuthStore((state) => state.user);
  const sessionStatus = useAuthStore((state) => state.sessionStatus);
  const [dismissed, setDismissed] = useState(welcomeDismissed);
  const [nativeInstallAvailable, setNativeInstallAvailable] = useState(false);
  const [installed, setInstalled] = useState(() => installedInBrowser || isStandalonePwa());

  useEffect(() => {
    const unsubscribe = subscribeInstallPrompt(setNativeInstallAvailable);
    const mode = window.matchMedia?.("(display-mode: standalone)");
    const checkInstallMode = () => setInstalled(installedInBrowser || isStandalonePwa());
    const markInstalled = () => {
      installedInBrowser = true;
      checkInstallMode();
    };
    const syncDismissal = (event) => {
      if (event.key === welcomeStorageKey && event.newValue === "true") setDismissed(true);
    };
    mode?.addEventListener("change", checkInstallMode);
    window.addEventListener("appinstalled", markInstalled);
    window.addEventListener("storage", syncDismissal);
    return () => {
      unsubscribe();
      mode?.removeEventListener("change", checkInstallMode);
      window.removeEventListener("appinstalled", markInstalled);
      window.removeEventListener("storage", syncDismissal);
    };
  }, []);

  function dismiss() {
    dismissedInMemory = true;
    setDismissed(true);
    try {
      localStorage.setItem(welcomeStorageKey, "true");
    } catch {
      // Keep dismissal for the current visit when browser storage is unavailable.
    }
  }

  const showAccountActions = !user && sessionStatus === "anonymous";
  const installOption = installed ? null : nativeInstallAvailable ? "native" : mobileInstallOption();
  const [showInstallInvite, setShowInstallInvite] = useState(false);

  useEffect(() => {
    if (installOption) setShowInstallInvite(true);
  }, [installOption]);

  if (dismissed || (!showAccountActions && (installed || (!installOption && !showInstallInvite)))) return null;
  return <WelcomeDialog showAccountActions={showAccountActions} installOption={installOption} onDismiss={dismiss} />;
}
