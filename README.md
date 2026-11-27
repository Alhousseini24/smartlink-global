# Installer les outils
npm install -g csso-cli terser

# Minifier les CSS
csso assets/css/variables.css -o assets/css/variables.min.css
csso assets/css/style.css -o assets/css/style.min.css
csso assets/css/animations.css -o assets/css/animations.min.css
csso assets/css/responsive.css -o assets/css/responsive.min.css

# Minifier les JS
terser assets/js/main.js -c -m -o assets/js/main.min.js
terser assets/js/animations.js -c -m -o assets/js/animations.min.js
terser assets/js/slider.js -c -m -o assets/js/slider.min.js
terser assets/js/form.js -c -m -o assets/js/form.min.js