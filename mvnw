#!/bin/sh
# Maven Wrapper Startup Script
MAVEN_PROJECTBASEDIR=$(dirname "$0")
MAVEN_WRAPPER_JAR="$MAVEN_PROJECTBASEDIR/.mvn/wrapper/maven-wrapper.jar"
MAVEN_WRAPPER_PROPERTIES="$MAVEN_PROJECTBASEDIR/.mvn/wrapper/maven-wrapper.properties"

if [ ! -f "$MAVEN_WRAPPER_JAR" ]; then
    echo "Maven wrapper jar not found. Please run 'mvn -N io.takari:maven:wrapper' to generate it."
    exit 1
fi

exec java -jar "$MAVEN_WRAPPER_JAR" "$@"
