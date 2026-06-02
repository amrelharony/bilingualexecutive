// The Tailwind CLI runs Tailwind itself; autoprefixer adds vendor prefixes for
// the browser range Tailwind's default targets imply.
module.exports = {
  plugins: {
    autoprefixer: {},
  },
};
