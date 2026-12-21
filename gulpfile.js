const gulp = require("gulp");
const browserSync = require("browser-sync").create();
const sass = require("gulp-sass")(require("sass"));
const cleanCSS = require("gulp-clean-css");
const autoprefixer = require("gulp-autoprefixer");
const rename = require("gulp-rename");
const imagemin = require("gulp-imagemin");
const htmlmin = require("gulp-htmlmin");

const paths = {
  html: "src/*.html",
  sassEntry: "src/sass/style.scss",
  sass: "src/sass/**/*.+(scss|sass)",
  js: "src/js/**/*.js",
  fonts: "src/fonts/**/*",
  icons: "src/icons/**/*",
  images: "src/img/**/*",
  assets: "src/assets/**/*",
  dist: "dist",
};

function server(done) {
  browserSync.init({
    server: { baseDir: paths.dist },
    notify: false,
    open: false,
  });
  done();
}

function html() {
  return gulp
    .src(paths.html)
    .pipe(htmlmin({ collapseWhitespace: true, conservativeCollapse: true }))
    .pipe(gulp.dest(paths.dist))
    .pipe(browserSync.stream());
}

function styles() {
  return gulp
    .src(paths.sassEntry)
    .pipe(sass({ outputStyle: "compressed" }).on("error", sass.logError))
    .pipe(rename({ suffix: ".min" }))
    .pipe(autoprefixer())
    .pipe(cleanCSS())
    .pipe(gulp.dest("dist/css"))
    .pipe(browserSync.stream());
}

function scripts() {
  return gulp
    .src(paths.js)
    .pipe(gulp.dest("dist/js"))
    .pipe(browserSync.stream());
}

function fonts() {
  return gulp
    .src(paths.fonts)
    .pipe(gulp.dest("dist/fonts"))
    .pipe(browserSync.stream());
}

function icons() {
  return gulp
    .src(paths.icons)
    .pipe(gulp.dest("dist/icons"))
    .pipe(browserSync.stream());
}

function images() {
  return gulp
    .src(paths.images)
    .pipe(imagemin())
    .pipe(gulp.dest("dist/img"))
    .pipe(browserSync.stream());
}

function assets() {
  return gulp
    .src(paths.assets)
    .pipe(gulp.dest("dist/assets"))
    .pipe(browserSync.stream());
}

function watch() {
  gulp.watch(paths.html, html);
  gulp.watch(paths.sass, styles);
  gulp.watch(paths.js, scripts);
  gulp.watch(paths.fonts, fonts);
  gulp.watch(paths.icons, icons);
  gulp.watch(paths.images, images);
  gulp.watch(paths.assets, assets);
}

const build = gulp.parallel(
  styles,
  scripts,
  fonts,
  icons,
  images,
  assets,
  html
);

const dev = gulp.series(
  gulp.parallel(styles, scripts, fonts, icons, images, assets, html),
  gulp.parallel(watch, server)
);

exports.server = server;
exports.html = html;
exports.styles = styles;
exports.scripts = scripts;
exports.fonts = fonts;
exports.icons = icons;
exports.images = images;
exports.assets = assets;
exports.watch = watch;
exports.build = build;
exports.default = dev;
