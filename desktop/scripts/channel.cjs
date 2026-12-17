const { brand } = require('../../shared/brand.json');

// Match build.mjs. Switching a test binary to prod never changes its OS identity.
module.exports = () => {
  const candidate = process.env.OPENTV_API_ENV === 'test' || process.env.OPENTV_UPDATE_CHANNEL === 'test';
  const name = candidate ? 'OpenDesign TV Candidate' : 'OpenDesign TV';
  const artifact = brand.artifactPrefix + '-${version}-${os}-${arch}';
  return {
    artifactName: artifact + '.${ext}',
    portable: { artifactName: artifact + '-portable.${ext}' },
    appId: candidate ? 'io.opentv.desktop.candidate' : 'io.opentv.desktop',
    nsis: { artifactName: artifact + '-setup.${ext}', shortcutName: name, uninstallDisplayName: name },
    protocols: [{ name, schemes: [candidate ? 'opendesign-tv-candidate' : 'opendesign-tv'] }],
    // A test install must never take over or uninstall the release associations.
    fileAssociations: candidate ? [] : [
      { ext: 'odtv', mimeType: 'application/x-opendesign-tv' },
      { ext: 'opendesign-tv.zip', mimeType: 'application/x-opendesign-tv-zip' },
      { ext: 'opentv.zip', mimeType: 'application/x-opentv-zip' },
    ].map(({ ext, mimeType }) => ({
      ext, mimeType, name: 'OpenDesignTV.' + ext, description: 'OpenDesign TV Project', role: 'Editor',
    })),
  };
};
