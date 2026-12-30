shader_type spatial;
render_mode ambient_light_disabled, specular_disabled;
// Pour les téléphones : trois fois moins d'images lues à chaque point du sol.
#define LEGER
#include "res://scripts/terrain.gdshaderinc"
