module.exports = {
  extends: ['expo', 'prettier'],
  rules: {
    'no-restricted-syntax': [
      'error',
      {
        selector: 'Literal[value=/^(?!.*\\bt\\().*$/]',
        message: 'Use t() for all user-facing strings.',
      },
    ],
  },
};
