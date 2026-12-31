import type { SharedMessages } from './en';

export const ca: SharedMessages = {
  common: {
    loading: 'S’està carregant…',
    close: 'Tanca',
    cancel: 'Cancel·la',
    save: 'Desa',
    saving: 'S’està desant…',
    delete: 'Suprimeix',
    deleting: 'S’està suprimint…',
    choose: 'Tria…',
    date: 'Data',
    cannotUndo: 'Aquesta acció no es pot desfer.',
  },
  shell: {
    language: 'Llengua',
    openMenu: 'Obre el menú',
    closeMenu: 'Tanca el menú',
    otherApps: 'Altres aplicacions',
  },
  account: {
    connecting: 'S’està connectant amb Google…',
    signInFailed: 'No s’ha pogut iniciar la sessió',
    signIn: 'Inicia la sessió',
    signInGoogle: 'Inicia la sessió amb Google',
    continueAs: (email) => `Continua com a ${email}`,
    openSheet: 'Obre el full',
    reconnect: 'Torna a connectar',
    signOut: 'Tanca la sessió',
    demoTitle: 'Estàs veient dades d’exemple.',
    demoText: 'Inicia la sessió amb Google per fer servir les teves dades.',
  },
  errors: {
    dateInvalid: 'Data no vàlida: {date}',
    sessionExpired: 'La teva sessió de Google ha caducat. Torna a iniciar la sessió per continuar desant.',
    googleSignInLoad: 'No s’ha pogut carregar l’inici de sessió de Google. Comprova la connexió o el bloquejador d’anuncis.',
    googleSignInCancelled: 'S’ha cancel·lat l’inici de sessió.',
    googleProfile: 'No s’ha pogut llegir el teu perfil de Google ({status}).',
    googleApi: 'Error {status} de l’API de Google: {reason}',
    appsScriptApi: 'Error {status} de l’API d’Apps Script: {reason}',
  },
};
