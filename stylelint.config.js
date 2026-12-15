/** @type {import('stylelint').Config} */
export default {
    extends: [
        'stylelint-config-standard-scss',
        'stylelint-config-recess-order',
    ],
    ignoreFiles: ['build/**'],
    rules: {
        // Klassenavnene følger ikke kebab-case konsekvent (bl.a. Bootstrap- og OpenLayers-klasser)
        'selector-class-pattern': null,
        'keyframes-name-pattern': null,
        'custom-property-pattern': null,
    },
};
