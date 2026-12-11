const path = require('path');
const fs = require('fs');
const CssMinimizerPlugin = require("css-minimizer-webpack-plugin");
const MiniCssExtractPlugin = require("mini-css-extract-plugin");
const HtmlWebpackPlugin = require('html-webpack-plugin');
const CopyPlugin = require("copy-webpack-plugin");
const JsonMinimizerPlugin = require("json-minimizer-webpack-plugin");
const collector = ('./plugins/babel-plugin-static-collector.mjs');

const babel_loader = {
	loader: "babel-loader",
	options: {
		presets: [
			[
				'@babel/preset-env',
				{
					// 'debug': true,
					'useBuiltIns': 'usage',
					// 'corejs': { version: 3.37, proposals: true },
					'corejs': 3,
					'targets': [ "last 5 years", "not dead", "ios 16" ]
					// 'targets': { chrome: "20" }
				},
			],
		],
	},
}

const babel_doc_collector = (withDocs) => ({
	loader: 'babel-loader',
	options: {
		presets: [['@babel/preset-env', { modules: false }]],
		plugins: [[collector, { enabled: withDocs, debug: false }]],
	},
});

// const babel_plugin = {
// 	test: /\.(js)$/,
// 	exclude: /node_modules/,
// 	use: [ babel_loader ],
// }

//////////////////////////////////////////////////////////////////////////////

const ExtResFromSchema = {
	barPlot: { version: "0.3.5" },
	barSlider: { version: "0.3.5" },
	barSliderFull: { version: "0.3.5" },
	chatBotJson: { version: "0.5.4" },
	chatTextAudio: { version: "0.5.5" },
	// vueExamplePropsEmit: { version: "0.3.3" },
	// vueExamplePinia: { version: "0.3.3" },
	connectedFrames: { version: "0.3.5" },
	filledBar: { version: "0.3.5" },
	freePaint: { version: "0.3.6" },
	freePaintMult: { version: "0.3.7" },
	freePaintRecog: { version: "0.4.5" },
	imageHighlighting: { version: "0.2.4" },
	inputfield: { version: "0.3.5" },
	inputGrid: { version: "0.3.5" },
	inputInserts: { version: "0.3.5" },
	numberLine: { version: "0.3.5" },
	numberLineWithAnnotations: { version: "0.3.5" },
	numberLineWithArcs: { version: "0.3.5" },
	numbersByPictures: { version: "0.3.5" },
	pikasTextEntry: { version: "0.3.7" },
	pointArea: { version: "0.3.5" },
	pointAreaExt: { version: "0.5.5" },
	ratings: { version: "0.4.5" },
	recordAudio: { version: "0.4.5" },
	rectArrayMarkable: { version: "0.3.5" },
	stampImages: { version: "0.3.5" },
	textareaInserts: { version: "0.3.5" },
};

const CopyPluginAdditionalPatterns = {
	ratings: [
		{ from: './libs/img/star.svg', to: 'star.svg' },
		{ from: './libs/img/barbell.svg', to: 'barbell.svg' },
	],
}

//////////////////////////////////////////////////////////////////////////////

function getEditorCfg ( env, argv ) {

	const outName = 'jsonEditor';
	const srcDir = './json_editor';
	const dst_dir = 'docs';

	return {

		entry: `${srcDir}/main.js`,

		output: {
			// path: path.resolve(__dirname, 'dist/jsonEditor'),
			path: path.resolve(__dirname, dst_dir),
			filename: `${outName}.js`,
		},

		devtool: argv.mode==='production' ? undefined : 'inline-source-map',

		module: {
			rules: [
				{
					test: /\.js$/,
					use: [
						// Ist für den Editor nicht notwendig, aber so wird der finale Code auch im Editor gestestet
						babel_loader,
						babel_doc_collector(true),
						{
							loader: 'ifdef-loader',
							options: {
								__DEVELOP: argv.mode==='production' ? false : true,
								__EDITOR: true,
								__item: '',
								__VueExamples: false, // to enable Vue examples in editor
							}
						}
					],
					exclude: /node_modules/,
				},{
					test: /\.css$/,
					use: [ MiniCssExtractPlugin.loader, 'css-loader' ],
					exclude: /node_modules/,
				},{
					test: /\.(png|svg)$/,
					type: 'asset/inline',
				}
			],
		},

		plugins: [

			new HtmlWebpackPlugin({
				filename: `${outName}.html`,
				template: `${srcDir}/main.html`,
			}),

			new MiniCssExtractPlugin({
				filename: `${outName}.css`,
			}),

			new CopyPlugin({
				patterns: [
					{ from: path.resolve( __dirname, 'json_editor/', 'jsoneditor-nightly.js' ), to: path.resolve( __dirname, dst_dir, 'jsoneditor-nightly.js' ) },
					...Object.values(CopyPluginAdditionalPatterns).flat(),
				],
			}),
		],

		optimization: {
			minimizer: [
				`...`,
				new CssMinimizerPlugin(),
			],
		},

	};
}

//////////////////////////////////////////////////////////////////////////////

function hasSchemaScoringVals( extres ) {
	const schema = require( path.resolve( __dirname, 'json_editor/schemes', `${extres}.schema.json` ) );
	const erg = !!schema.properties?.dataSettings?.properties?.scoringVals;
//	console.log( '##########################################', extres, erg );
	return erg;
}

const extres_subdir = 'dist/ext_res';
const extres_dir = path.resolve( __dirname, extres_subdir );

const manifest_default = {
	"manifest_version": "V1",
	"name": "example-plugin",
	"version": "1.2.3",
	"repository": "https://github.com/DIPFtba/msk-oc-externalpageframes.git",
	"entryPoint": "main.html",
	"branch": "jsonEditor",
	"subdirectory": "dist/ext_res/",
	"author": "blauwaldt.it UG (haftungsbeschraenkt)",
	"license": "MIT",
	"updatePolicy": {
		"autoUpdateMinor": true,
		"ignorePatchVersion": false
	}
};

// get webpack config for online JSON editor
const getExtResFromSchemaWebPackConfig = (argv, extres) => ({

	context: path.resolve( __dirname, 'json_editor/class_extensions' ),
	entry: './main.js',
	output: {
		chunkFilename: '[name].js',
		path: path.resolve( extres_dir, extres ),
		filename: 'main.js' ,
	},

	module: {
		rules: [
			{
				test: /\.js$/,
				use: [
					babel_loader,
					babel_doc_collector(false), // im Editor werden die docs gesammelt, hier nicht
					{
						loader: 'ifdef-loader',
						options: {
							__CLASS: extres,
							__DEVELOP: argv.mode==='production' ? false : true,
							__EDITOR: false,
							__CANHAVESCORINGVALS: hasSchemaScoringVals( extres ),
							__item: '',
						}
					},
				],
				exclude: /node_modules/,
			},{
				test: /\.css$/,
				use: [ MiniCssExtractPlugin.loader, 'css-loader' ],
				exclude: /node_modules/,
			},{
				test: /\.(png|svg)$/,
				type: 'asset/inline',
			},{
				test: /\.json$/i,
				type: "asset/resource",
			},
		]
	},

	plugins: [

		new HtmlWebpackPlugin({
			filename: 'main.html',
			template: '../../examples/main.html',
		}),

		new MiniCssExtractPlugin({
			filename: 'main.css',
		}),

		new CopyPlugin({
			patterns: [
				{ from: path.resolve( __dirname, 'json_editor/schemes/', `${extres}.schema.json` ), to: path.resolve( extres_dir, extres, 'extres_config.schema.json' ) },
				...( CopyPluginAdditionalPatterns[extres] || [] ),
			],
		}),

	],

	optimization: {
		minimizer: [
			`...`,
			new CssMinimizerPlugin(),
			new JsonMinimizerPlugin(),
		],
	},

	devtool: argv.mode==='production' ? undefined : 'inline-source-map',
})

//////////////////////////////////////////////////////////////////////////////

const branch = require('child_process').execSync('git rev-parse --abbrev-ref HEAD').toString().trim();

function createManifestFile( extres, data ) {

	fs.mkdirSync(
		path.resolve( extres_dir, extres ),
		{ recursive: true }
	);

	const manifest = Object.assign( {},
		manifest_default,
		{
			name: extres,
			subdirectory: `${extres_subdir}/${extres}`,
			branch: branch ?? 'jsonEditor',
		},
		data
	);

	fs.writeFileSync( path.resolve( extres_dir, extres, "manifest.json" ), JSON.stringify( manifest ) );
}

//////////////////////////////////////////////////////////////////////////////

function getToolsCfg () {

	return {

		entry: './json_editor/tools/collectI18nData.js',
		output: {
			path: path.resolve(__dirname, 'dist/tools'),
			filename: 'collectI18nData.js',
		},
		externals: {
			fs: 'commonjs fs',
			path: 'commonjs path',
		},

	}
}

//////////////////////////////////////////////////////////////////////////////

module.exports = ( env, argv ) => {

	let cfg = getEditorCfg( env, argv );

	if ( env.WEBPACK_SERVE ) {

		if ( Array.isArray(cfg) ) {
			throw( "Error: Only one item must be selected for 'webpack serve'" );
		}
		if ( cfg.stats ) {
			delete( cfg.stats );
		}
		cfg.devtool = 'cheap-module-source-map';
		cfg.devServer = {
			open: {
				target: [ cfg.output.filename.replace( /\.js$/, '.html' ) ],
				app: {
					name: 'chrome',
					arguments: [
						'--remote-debugging-port=9222',
						'--user-data-dir=C:\\temp\\chrome-debug' // unter Windows z. B. 'C:\\temp\\chrome-debug'
			],
				}
			}
		}

	} else {

		// schreibe extres_versions.json
		fs.writeFileSync(
			path.resolve( cfg.output.path, 'extres_versions.json' ),
			JSON.stringify( ExtResFromSchema ),
		);

		// Pfade in CopyPluginAdditionalPatterns patchen (jetzt relativ zu json_editor/class_extensions)
		Object.keys(CopyPluginAdditionalPatterns).forEach( key => {
			CopyPluginAdditionalPatterns[key] = CopyPluginAdditionalPatterns[key].map( pattern => ({
				...pattern,
				from: '../../'+pattern.from,
			}));
		})

		cfg = [ cfg ];
		Object.keys( ExtResFromSchema ).forEach( er =>{
			cfg.push( getExtResFromSchemaWebPackConfig( argv, er ) );
			createManifestFile( er, ExtResFromSchema[er] );
		})

		cfg.push( getToolsCfg() );

	}

	return cfg;
}
