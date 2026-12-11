export const officeTypes = {
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  docm: 'application/vnd.ms-word.document.macroEnabled.12',
  dot: 'application/msword',
  dotx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
  odt: 'application/vnd.oasis.opendocument.text',
  ott: 'application/vnd.oasis.opendocument.text-template',
  rtf: 'application/rtf',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  pps: 'application/vnd.ms-powerpoint',
  ppsx: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
  pot: 'application/vnd.ms-powerpoint',
  potx: 'application/vnd.openxmlformats-officedocument.presentationml.template',
  odp: 'application/vnd.oasis.opendocument.presentation',
  otp: 'application/vnd.oasis.opendocument.presentation-template',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  ots: 'application/vnd.oasis.opendocument.spreadsheet-template',
  csv: 'text/csv',
  pdf: 'application/pdf',
};

export const officeExtension = (name) => String(name).split('.').pop().toLowerCase();
export const isOfficeDocument = (name) => Object.hasOwn(officeTypes, officeExtension(name));

const officeDocumentTypes = {
  word: ['doc', 'docm', 'docx', 'dot', 'dotx', 'odt', 'ott', 'rtf'],
  cell: ['csv', 'ods', 'ots', 'xls', 'xlsx'],
  slide: ['odp', 'otp', 'pot', 'potx', 'pps', 'ppsx', 'ppt', 'pptx'],
  pdf: ['pdf'],
};

export const officeDocumentType = (extension) => {
  const normalized = String(extension).replace(/^\./, '').toLowerCase();
  return Object.keys(officeDocumentTypes).find((type) => officeDocumentTypes[type].includes(normalized));
};
