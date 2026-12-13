package com.shortylinks.shortylinks;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class ShortylinksApplication {

    public static void main(String[] args) {
        SpringApplication.run(ShortylinksApplication.class, args);
    }

}
