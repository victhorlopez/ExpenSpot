import type { SharedMessages } from './en';

export const es: SharedMessages = {
  common: {
    loading: 'Cargando…',
    close: 'Cerrar',
    cancel: 'Cancelar',
    save: 'Guardar',
    saving: 'Guardando…',
    delete: 'Eliminar',
    deleting: 'Eliminando…',
    choose: 'Elige…',
    date: 'Fecha',
    cannotUndo: 'Esta acción no se puede deshacer.',
  },
  shell: {
    language: 'Idioma',
    openMenu: 'Abrir menú',
    closeMenu: 'Cerrar menú',
    otherApps: 'Otras aplicaciones',
  },
  account: {
    connecting: 'Conectando con Google…',
    signInFailed: 'Error al iniciar sesión',
    signIn: 'Iniciar sesión',
    signInGoogle: 'Iniciar sesión con Google',
    continueAs: (email) => `Continuar como ${email}`,
    openSheet: 'Abrir hoja',
    reconnect: 'Reconectar',
    signOut: 'Cerrar sesión',
    demoTitle: 'Estás viendo datos de ejemplo.',
    demoText: 'Inicia sesión con Google para usar tus propios datos.',
  },
  errors: {
    dateInvalid: 'Fecha no válida: {date}',
    sessionExpired: 'Tu sesión de Google ha caducado. Vuelve a iniciar sesión para seguir guardando.',
    googleSignInLoad: 'No se ha podido cargar el inicio de sesión de Google. Comprueba tu conexión o tu bloqueador de anuncios.',
    googleSignInCancelled: 'Se ha cancelado el inicio de sesión.',
    googleProfile: 'No se ha podido leer tu perfil de Google ({status}).',
    googleApi: 'Error {status} de la API de Google: {reason}',
    appsScriptApi: 'Error {status} de la API de Apps Script: {reason}',
  },
};
