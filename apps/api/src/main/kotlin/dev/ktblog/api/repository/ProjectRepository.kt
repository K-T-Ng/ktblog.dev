package dev.ktblog.api.repository

import dev.ktblog.api.entity.Project
import org.springframework.data.jpa.repository.JpaRepository

interface ProjectRepository : JpaRepository<Project, Long>
