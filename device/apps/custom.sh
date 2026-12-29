# Your own app. Fill this in and set app = custom in unkindle.conf.
# The app draws the whole screen and reads touch itself; Amazon's interface is not there to help.
APP_NAME="My app"
APP_DIR="$US/myapp"
APP_CMD=./myapp
# As "pidof" knows it.
APP_PROCESS=myapp
APP_LOG="$US/myapp/myapp.log"
# Exit codes that mean "start me again", separated by spaces.
APP_RESTART_CODES=""
