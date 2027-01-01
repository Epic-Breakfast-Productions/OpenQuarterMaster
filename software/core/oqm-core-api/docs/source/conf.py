# Configuration file for the Sphinx documentation builder.
#
# For the full list of built-in configuration values, see the documentation:
# https://www.sphinx-doc.org/en/master/usage/configuration.html


# -- Project information -----------------------------------------------------
# https://www.sphinx-doc.org/en/master/usage/configuration.html#project-information
from pathlib import Path
from bs4 import BeautifulSoup
import json
import re

project = 'Core API'
copyright = '2026, <a href="https://epic-breakfast-productions.tech/">EBP</a>'
author = 'Greg Stewart, EBP'

# -- General configuration ---------------------------------------------------
# https://www.sphinx-doc.org/en/master/usage/configuration.html#general-configuration

extensions = [
	'sphinxcontrib.mermaid', # https://github.com/mgaitan/sphinxcontrib-mermaid
	"sphinx_design" # https://sphinx-design.readthedocs.io/en/latest/get_started.html
]

templates_path = ['_templates']
exclude_patterns = []

numbered_sections = True


# -- Options for HTML output -------------------------------------------------
# https://www.sphinx-doc.org/en/master/usage/configuration.html#options-for-html-output

html_theme = 'alabaster'
html_static_path = ['_static']
html_theme_options = {
	"logo": "logo.svg",
	"logo_name": True,
	# 'show_related': True,

	'github_user': 'Epic-Breakfast-Productions',
	'github_repo': 'OpenQuarterMaster',
	'github_banner': True,
	"github_button": False,
	"show_relbars": True,
	# 'github_count': True,
	# 'extra_nav_links': {
	# 	'Index': 'genindex.html',
	# }

	'body_max_width': 'none',
	'page_width': '90%',
}
html_sidebars = {
	'**': [
		'about.html',
		'localtoc.html',
		'navigation.html',
		'searchbox.html',
	]
}

mermaid_dark_theme="forest"

def setup(app):
	app.connect("build-finished", post_process)

def build_feature_json(app, exception):
	print("Building feature json...")
	featuresDir = Path(app.outdir) / "features/"

	featuresData = {
		"list": [],
		"tree": {}
	}

	for html_file in featuresDir.rglob("*.html"):
		if html_file.name == "index.html":
			continue
		# print("Processing: " + str(html_file))
		with open(html_file, "r", encoding="utf-8") as f:
			content = BeautifulSoup(f, "html.parser")

		body = content.select_one("div.body")
		allHtags = body.find_all(re.compile(r"^h[1-6]$"))

		for curHtag in allHtags:
			curTitleText = curHtag.get_text().removesuffix("¶")
			curTitleText = curTitleText.split(" ", 1)

			curSectionNumber = curTitleText[0]
			curTitleText = curTitleText[1]

			curSectionNumber = curSectionNumber.removesuffix(".")
			sections = curSectionNumber.split(".")
			curFeature = "OQMCA-" + curSectionNumber

			thisData = {
				"feature": curFeature,
				"name": curTitleText,
				"combined": curFeature + " - " + curTitleText
			}
			featuresData["list"].append(thisData.copy())
			thisData["sub"] = {}

			# TODO:: make the tree
			curSelector = "OQMCA-"
			curFeaturesData = featuresData["tree"]
			while len(sections) > 1:
				curSection = sections.pop(0)

				if curSelector.endswith("-"):
					curSelector = curSelector + curSection
				else:
					curSelector = curSelector + "." + curSection

				if curFeaturesData is featuresData["tree"]:
					curFeaturesData = curFeaturesData[curSelector]["sub"]
				else:
					if curSelector not in curFeaturesData:
						curFeaturesData[curSelector] = {
							"sub": {}
						}
					curFeaturesData = curFeaturesData[curSelector]["sub"]

			curFeaturesData[curFeature] = thisData





	with open(app.outdir / "_static/features.json", "w") as f:
		json.dump(featuresData, f, indent=4, sort_keys=True)






def post_process(app, exception):
	if exception is not None or app.builder.name != "html":
		return
	print("Post processing.")

	build_feature_json(app, exception)
