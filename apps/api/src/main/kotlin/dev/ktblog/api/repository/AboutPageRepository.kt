package dev.ktblog.api.repository

import dev.ktblog.api.entity.AboutPage
import org.springframework.data.jpa.repository.JpaRepository

interface AboutPageRepository : JpaRepository<AboutPage, Long>
