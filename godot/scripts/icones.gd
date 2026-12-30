class_name Icones
extends RefCounted
## Les petits dessins de l'interface, en SVG : nets sur tous les écrans, sans fichier à charger.

const T := " stroke='#2b1d12' stroke-width='2.4' stroke-linejoin='round' stroke-linecap='round'"
const DESSINS := {
	gens = "<path d='M10 43c0-9 6-15 14-15s14 6 14 15z' fill='#c8553a'/><path d='M19 30l5 6 5-6' fill='#f3d9b0'/><circle cx='24' cy='17' r='9' fill='#e6b184'/><path d='M14 16c0-7 4-11 10-11s10 4 10 11c-4-4-7-5-10-5s-6 1-10 5z' fill='#5d3a22'/>",
	vivres = "<path d='M24 45V20' fill='none'/><path d='M24 20c-5-4-5-10 0-16 5 6 5 12 0 16z' fill='#f2c84b'/><path d='M24 29c-7 1-11-3-11-10 7 0 11 4 11 10zM24 29c7 1 11-3 11-10-7 0-11 4-11 10z' fill='#eab63a'/><path d='M24 40c-7 1-11-3-11-10 7 0 11 4 11 10zM24 40c7 1 11-3 11-10-7 0-11 4-11 10z' fill='#d99f2b'/>",
	moral = "<path d='M24 43C10 33 5 26 5 18 5 11 10 7 15 7c4 0 7 2 9 6 2-4 5-6 9-6 5 0 10 4 10 11 0 8-5 15-19 25z' fill='#e2574c'/><path d='M12 17c0-3 2-5 4-5' fill='none' stroke='#ffc9bd'/>",
	bois = "<path d='M9 27l24-14 8 8-22 17z' fill='#a8713f'/><ellipse cx='14' cy='32' rx='8' ry='9' fill='#e0b57c'/><ellipse cx='14' cy='32' rx='3.4' ry='4' fill='#c58f55'/><path d='M27 17l-4-7 7 1z' fill='#7da843'/>",
	pierre = "<path d='M6 38l5-17 13-9 13 6 5 20z' fill='#a9a59e'/><path d='M11 21l10 5 3-14M21 26l-3 12M21 26l16-8M31 38l6-20' fill='none'/><path d='M12 21l10 5 2-13z' fill='#d3cfc7'/>",
	printemps = "<g fill='#f6b3c6'><circle cx='24' cy='12' r='8'/><circle cx='36' cy='21' r='8'/><circle cx='31' cy='35' r='8'/><circle cx='17' cy='35' r='8'/><circle cx='12' cy='21' r='8'/></g><circle cx='24' cy='25' r='6.5' fill='#f5cf4e'/>",
	ete = "<path d='M24 2v7M24 39v7M2 24h7M39 24h7M8.500 8.500l5 5M34.500 34.500l5 5M8.500 39.500l5-5M34.500 13.500l5-5' stroke='#f5c23c' stroke-width='4.500'/><circle cx='24' cy='24' r='11' fill='#f9cf47'/>",
	automne = "<path d='M24 45V22' fill='none'/><path d='M24 38C10 37 6 28 8 19l6 3 1-9 6 5 3-14 3 14 6-5 1 9 6-3c2 9-2 18-16 19z' fill='#dd7a2c'/><path d='M24 40V18M24 32l-8-6M24 32l8-6' fill='none'/>",
	hiver = "<g stroke='#eaf6ff' stroke-width='4' fill='none'><path d='M24 4v40M6.700 14l34.600 20M6.700 34l34.600-20'/><path d='M18 7l6 6 6-6M18 41l6-6 6 6M7 21l8-2-2-8M41 27l-8 2 2 8M7 27l8 2-2 8M41 21l-8-2 2-8' stroke-width='3'/></g>",
	marteau = "<path d='M10 41l17-20 5 4-17 20c-3 2-7-1-5-4z' fill='#b07a45'/><path d='M20 12l9-7 14 12-4 5-5-2-4 6-9-8 2-4z' fill='#b9bdc0'/>",
	travail = "<path d='M11 5l5-1 17 36-5 3z' fill='#b07a45'/><path d='M37 5l-5-1-17 36 5 3z' fill='#9a6837'/><path d='M6 13c1-7 6-10 12-9l3 7c-5-1-9 0-11 4z' fill='#c3c7c9'/><path d='M42 16c0-8-6-13-15-12l-1 5c6 1 9 4 11 9z' fill='#a9adb0'/>",
	camp = "<path d='M4 41L24 9l20 32z' fill='#e6cd9f'/><path d='M24 9l-8 32H4zM24 9l8 32h12z' fill='#c8553a'/><path d='M24 24l-6 17h12z' fill='#4a3020'/><path d='M20 4l4 6 4-6' fill='none'/>",
	annuler = "<path d='M19 7L5 19l14 12v-8c10-1 16 3 20 13 2-15-6-23-20-22z' fill='#e8dcc4'/>",
	menu = "<path d='M9 13h30M9 24h30M9 35h30' stroke='#f3eee6' stroke-width='5'/>",
	fermer = "<path d='M12 12l24 24M36 12L12 36' stroke='#f3eee6' stroke-width='5.500'/>",
	suivant = "<path d='M10 7l27 17-27 17z' fill='#fff4dd'/>",
	epees = "<path d='M7 5l5 1 23 25-4 4L7 11z' fill='#d5dadd'/><path d='M41 5l-5 1-23 25 4 4L41 11z' fill='#b7bdc1'/><path d='M27 38l11-11M10 27l11 11' fill='none' stroke-width='4'/><path d='M34 34l7 7M14 34l-7 7' stroke='#8d5a31' stroke-width='5'/>",
	bouclier = "<path d='M24 4c6 4 11 5 17 5 0 17-4 28-17 35C11 37 7 26 7 9c6 0 11-1 17-5z' fill='#c8553a'/><path d='M24 11v26M13 20h22' stroke='#f2d9a6' stroke-width='4' fill='none'/>",
	griffe = "<path d='M11 7c4 11 3 22-3 33M23 5c4 13 3 26-3 38M35 7c4 11 3 22-3 33' stroke='#2b1d12' stroke-width='10'/><path d='M11 7c4 11 3 22-3 33M23 5c4 13 3 26-3 38M35 7c4 11 3 22-3 33' stroke='#f0654d' stroke-width='6'/>",
	alerte = "<path d='M24 5l20 36H4z' fill='#f0b93a'/><path d='M24 17v12M24 35v.500' stroke-width='5'/>",
	toit = "<path d='M9 24v19h30V24' fill='#e3c48f'/><path d='M3 26L24 6l21 20-4 4-17-16L7 30z' fill='#c79443'/><path d='M20 43V31h8v12z' fill='#5a3a24'/>",
	panier = "<path d='M12 22C12 8 36 8 36 22' fill='none' stroke-width='3.500'/><g fill='#c0392f'><circle cx='17' cy='21' r='5'/><circle cx='26' cy='18' r='5'/><circle cx='33' cy='21' r='4.500'/></g><path d='M6 23h36l-5 19H11z' fill='#c99a58'/><path d='M8 31h32M17 24l2 17M31 24l-2 17' fill='none'/>",
	arc = "<path d='M13 4c22 6 28 22 26 40-2-14-10-28-26-40z' fill='#a8713f'/><path d='M13 4l26 40' stroke='#efe6d2' stroke-width='1.600'/><path d='M6 42L36 14' stroke='#caa36a' stroke-width='3.500'/><path d='M41 9l-10 3 7 7z' fill='#d5dadd'/><path d='M5 36l1 7 7 1' fill='none' stroke='#c8553a' stroke-width='3.500'/>",
	poisson = "<path d='M4 24c8-13 22-14 30-3l10-8c-2 7-2 15 0 22l-10-8C26 38 12 37 4 24z' fill='#5fb0d6'/><circle cx='13' cy='22' r='2' fill='#2b1d12'/><path d='M20 16c3 5 3 11 0 16' fill='none'/>",
	etoile = "<path d='M24 4l6 13 14 2-10 10 2 14-12-7-12 7 2-14L4 19l14-2z' fill='#f5c84a'/>",
	fete = "<path d='M24 45c-9 0-14-6-14-13 0-8 7-11 8-20 5 3 7 7 7 11 2-1 3-3 3-6 6 4 10 9 10 16 0 7-5 12-14 12z' fill='#ef8d2f'/><path d='M24 45c-5 0-7-3-7-7 0-5 5-6 6-12 4 3 8 7 8 12 0 4-3 7-7 7z' fill='#fbdc62'/>",
	fleche = "<path d='M24 5l17 18H31v20H17V23H7z' fill='#8fc85a'/>",
	boussole = "<circle cx='24' cy='24' r='19' fill='#e8dcc4'/><path d='M33 13l-5 15-13 7 5-15z' fill='#c8553a'/><circle cx='24' cy='24' r='2.500' fill='#2b1d12'/>",
	echange = "<path d='M30 5l12 10-12 10v-6H8v-8h22z' fill='#8fc85a'/><path d='M18 23L6 33l12 10v-6h22v-8H18z' fill='#e6b54a'/>",
	objectif = "<path d='M12 45V4' stroke='#b07a45' stroke-width='5'/><path d='M13 6c10-5 14 5 27 0-3 7-3 11 0 18-13 5-17-5-27 0z' fill='#f0b93a'/>",
	produire = "<path d='M20 4h8l1 6 5 2 5-4 5 6-4 5 1 5 6 2-1 7-6 1-3 5 3 5-6 5-5-3-5 1-2 5h-7l-1-6-5-2-5 3-5-6 4-5-2-5-5-1v-8l6-1 2-5-3-5 6-5 5 3 4-1z' fill='#b9bdc0'/><circle cx='24' cy='25' r='7' fill='#5b4636'/>",
	cadenas = "<path d='M14 22v-6c0-14 20-14 20 0v6' fill='none' stroke='#cfc6b6' stroke-width='5'/><path d='M9 21h30v22H9z' fill='#d9a441'/><path d='M24 29v6' stroke-width='5'/>",
	oeil = "<path d='M3 24c10-16 32-16 42 0-10 16-32 16-42 0z' fill='#f3eee6'/><circle cx='24' cy='24' r='8' fill='#4c8fb5'/><circle cx='24' cy='24' r='3' fill='#2b1d12'/>",
	quartier = "<path d='M4 40c6-6 34-6 40 0' fill='none' stroke='#b98ad6' stroke-width='4'/><path d='M4 24L13 13l9 11v12H4z' fill='#d8b13c'/><path d='M26 24l9-11 9 11v12H26z' fill='#c9663a'/><path d='M14 28L24 15l10 13v13H14z' fill='#e3c48f'/><path d='M21 41v-8h6v8z' fill='#5a3a24'/>",
	coche = "<path d='M8 25l11 12L41 11' fill='none' stroke='#8fc85a' stroke-width='8'/>",
	reste = "<circle cx='24' cy='24' r='7' fill='#c8bda8' stroke='none'/>",
	savoir = "<circle cx='24' cy='24' r='19' fill='#b07a45'/><circle cx='24' cy='24' r='13' fill='#5b4636'/><path d='M24 6v36M6 24h36M11 11l26 26M37 11L11 37' stroke='#d9a768' stroke-width='4'/><circle cx='24' cy='24' r='5' fill='#e3c48f'/>",
	parole = "<path d='M5 8h38v25H25l-11 10V33H5z' fill='#f3e6c8'/><path d='M13 17h22M13 24h15' fill='none' stroke-width='3'/>",
}
const POINTS := 96

static var _faites := {}

static func prendre(nom: String) -> Texture2D:
	if not DESSINS.has(nom):
		return null
	if not _faites.has(nom):
		var im := Image.new()
		im.load_svg_from_string("<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48'><g fill='none'%s>%s</g></svg>" % [T, DESSINS[nom]], POINTS / 48.0)
		im.generate_mipmaps()
		_faites[nom] = ImageTexture.create_from_image(im)
	return _faites[nom]
