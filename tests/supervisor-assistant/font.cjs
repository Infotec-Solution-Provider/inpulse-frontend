module.exports = {
  "https://fonts.googleapis.com/css2?family=Fira+Sans:wght@400;500;600&display=swap": [400, 500, 600]
    .map((weight) => `@font-face { font-family: 'Fira Sans'; font-weight: ${weight}; src: local('Arial'); }`)
    .join("\n"),
};
