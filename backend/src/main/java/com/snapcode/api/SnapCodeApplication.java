package com.snapcode.api;

import com.snapcode.api.config.GeminiProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties(GeminiProperties.class)
public class SnapCodeApplication {
    public static void main(String[] args) {
        SpringApplication.run(SnapCodeApplication.class, args);
    }
}
